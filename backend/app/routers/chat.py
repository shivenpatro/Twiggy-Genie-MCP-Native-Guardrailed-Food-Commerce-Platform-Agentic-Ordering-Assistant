"""Streaming chat router (SSE) and per-user chat thread history (G1, G3)."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agent.graph import stream_genie_turn
from app.database import get_db, get_session_factory
from app.models import ChatMessage, ChatThread, User, utcnow
from app.schemas import ChatStreamRequest
from app.security import get_current_bearer_token, get_current_user
from app.services.memory_service import get_user_preferences

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/threads")
async def list_threads(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(ChatThread)
        .where(ChatThread.user_id == current_user.id)
        .order_by(ChatThread.updated_at.desc())
        .limit(30)
    )
    threads = (await db.execute(stmt)).scalars().all()
    return {
        "ok": True,
        "threads": [
            {
                "id": t.id,
                "title": t.title,
                "created_at": t.created_at.isoformat(),
                "updated_at": t.updated_at.isoformat(),
            }
            for t in threads
        ],
    }


@router.get("/threads/{thread_id}")
async def get_thread(
    thread_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    stmt = (
        select(ChatThread)
        .options(selectinload(ChatThread.messages))
        .where(ChatThread.id == thread_id)
    )
    thread = (await db.execute(stmt)).scalar_one_or_none()
    if thread is None or thread.user_id != current_user.id:
        raise HTTPException(
            status_code=404,
            detail={"error_code": "THREAD_NOT_FOUND", "message": "Chat thread not found."},
        )
    return {
        "ok": True,
        "thread": {
            "id": thread.id,
            "title": thread.title,
            "messages": [
                {
                    "id": m.id,
                    "role": m.role,
                    "content": m.content,
                    "tool_traces": m.tool_traces or [],
                    "order_id": m.order_id,
                    "created_at": m.created_at.isoformat(),
                }
                for m in thread.messages
            ],
        },
    }


@router.post("/stream")
async def chat_stream(
    payload: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
    bearer_token: str = Depends(get_current_bearer_token),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    # Load or create strict per-user thread
    thread: ChatThread | None = None
    history: list[dict] = []
    if payload.thread_id:
        stmt = (
            select(ChatThread)
            .options(selectinload(ChatThread.messages))
            .where(ChatThread.id == payload.thread_id)
        )
        candidate = (await db.execute(stmt)).scalar_one_or_none()
        if candidate is not None and candidate.user_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail={"error_code": "THREAD_FORBIDDEN", "message": "This chat thread belongs to another user."},
            )
        if candidate is not None:
            thread = candidate
            history = [
                {
                    "role": m.role,
                    "content": m.content,
                    "tool_traces": m.tool_traces or [],
                }
                for m in candidate.messages
            ]

    if thread is None:
        tid = payload.thread_id or f"thr_{uuid.uuid4().hex[:14]}"
        title = payload.message.strip()[:56] or "New Order Chat"
        thread = ChatThread(id=tid, user_id=current_user.id, title=title)
        db.add(thread)
        await db.flush()

    user_msg = ChatMessage(
        id=f"msg_{uuid.uuid4().hex[:14]}",
        thread_id=thread.id,
        role="user",
        content=payload.message.strip(),
        tool_traces=[],
    )
    thread.updated_at = utcnow()
    db.add(user_msg)
    await db.commit()

    thread_id = thread.id
    thread_title = thread.title
    preferences = await get_user_preferences(db, current_user.id)

    async def sse_generator():
        yield f"event: thread\ndata: {json.dumps({'thread_id': thread_id, 'title': thread_title})}\n\n"
        try:
            async for item in stream_genie_turn(
                user=current_user,
                bearer_token=bearer_token,
                message=payload.message.strip(),
                history=history,
                preferences=preferences,
            ):
                ev_name = item["event"]
                ev_data = item["data"]
                if ev_name == "_complete":
                    # Persist assistant message with tool traces + linked order_id
                    msg_id = f"msg_{uuid.uuid4().hex[:14]}"
                    created_oid = (ev_data.get("order_created") or {}).get("order_id")
                    factory = get_session_factory()
                    async with factory() as save_db:
                        save_db.add(
                            ChatMessage(
                                id=msg_id,
                                thread_id=thread_id,
                                role="assistant",
                                content=ev_data["reply"],
                                tool_traces=ev_data["tool_traces"],
                                order_id=created_oid,
                            )
                        )
                        t_row = await save_db.get(ChatThread, thread_id)
                        if t_row is not None:
                            t_row.updated_at = utcnow()
                        await save_db.commit()

                    done_payload = {
                        "message_id": msg_id,
                        "thread_id": thread_id,
                        "agent_mode": ev_data["agent_mode"],
                        "model": ev_data["model"],
                        "usage": ev_data["usage"],
                    }
                    yield f"event: done\ndata: {json.dumps(done_payload)}\n\n"
                else:
                    yield f"event: {ev_name}\ndata: {json.dumps(ev_data, ensure_ascii=False)}\n\n"
        except Exception as exc:
            err = {"code": "CHAT_STREAM_ERROR", "message": str(exc)}
            yield f"event: error\ndata: {json.dumps(err)}\n\n"

    return StreamingResponse(
        sse_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
