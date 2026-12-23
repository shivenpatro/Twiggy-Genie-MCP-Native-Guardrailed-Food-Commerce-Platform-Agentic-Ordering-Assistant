"""Orders API routes including SSE real-time status stream (M2, G3)."""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.pubsub import order_hub
from app.schemas import PlaceOrderRequest
from app.security import get_current_user
from app.services.order_service import (
    cancel_order_service,
    list_orders_service,
    place_order_service,
    preview_order_service,
    track_order_service,
)

router = APIRouter(prefix="/api/orders", tags=["orders"])


def _order_http_status(code: str) -> int:
    if code == "ORDER_NOT_FOUND":
        return 404
    if code == "CONFIRMATION_FORBIDDEN":
        return 403
    if code in ("CONFIRMATION_ALREADY_USED", "ORDER_NOT_CANCELLABLE", "ORDER_ALREADY_CANCELLED", "CART_TAMPERED_OR_CHANGED"):
        return 409
    return 400


@router.post("/preview")
async def preview_order(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await preview_order_service(db, current_user)
    if not result.get("ok"):
        raise HTTPException(status_code=_order_http_status(result.get("error_code", "")), detail=result)
    return result


@router.post("")
async def place_order(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await place_order_service(
        db,
        current_user,
        confirmation_id=payload.confirmation_id,
        high_value_confirmed=payload.high_value_confirmed,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=_order_http_status(result.get("error_code", "")), detail=result)
    return result


@router.get("")
async def list_orders(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return {"ok": True, "orders": await list_orders_service(db, current_user)}


@router.get("/{order_id}")
async def get_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await track_order_service(db, current_user, order_id)
    if not result.get("ok"):
        raise HTTPException(status_code=_order_http_status(result.get("error_code", "")), detail=result)
    return result


@router.post("/{order_id}/cancel")
async def cancel_order(
    order_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await cancel_order_service(db, current_user, order_id)
    if not result.get("ok"):
        raise HTTPException(status_code=_order_http_status(result.get("error_code", "")), detail=result)
    return result


@router.get("/{order_id}/stream")
async def stream_order_updates(
    order_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    """SSE endpoint streaming live lifecycle transitions for an order belonging to current_user."""
    initial = await track_order_service(db, current_user, order_id)
    if not initial.get("ok"):
        raise HTTPException(status_code=404, detail=initial)

    oid = initial["order"]["order_id"]
    queue = await order_hub.subscribe(oid)

    async def event_generator():
        try:
            # Emit full initial snapshot immediately
            yield f"event: snapshot\ndata: {json.dumps(initial['order'])}\n\n"
            if initial["order"]["is_terminal"]:
                return

            while True:
                if await request.is_disconnected():
                    break
                try:
                    update_ev = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"event: status\ndata: {json.dumps(update_ev)}\n\n"
                    if update_ev.get("terminal"):
                        break
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            await order_hub.unsubscribe(oid, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
