"""LangGraph Genie Agent orchestrating real /mcp Streamable HTTP tool calls & SSE streaming (M4, G1)."""

from __future__ import annotations

import json
import logging
import time
import uuid
from collections.abc import AsyncGenerator
from typing import Annotated, Any, TypedDict

from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.tools import StructuredTool
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from pydantic import BaseModel, Field

from app.agent.fallback_planner import run_deterministic_mcp_turn
from app.agent.llm_factory import estimate_cost, extract_token_usage, get_configured_llm_specs
from app.agent.mcp_client import TwiggyMCPClient
from app.agent.prompts import build_genie_system_prompt
from app.config import get_settings
from app.guardrails import wrap_untrusted_catalogue_text
from app.models import User

logger = logging.getLogger("twiggy.agent")


# --- LangChain Structured Tool Argument Schemas mirroring exact 8 MCP tools ---
class _SearchArgs(BaseModel):
    query: str | None = None
    cuisine: str | None = None
    city: str | None = None
    max_price: int | None = None
    min_rating: float | None = None
    max_eta_minutes: int | None = None
    spice_level: int | None = None
    only_open: bool = True


class _GetMenuArgs(BaseModel):
    restaurant_id: str
    only_safe: bool = False
    max_price: int | None = None
    spice_level: int | None = None


class _AddToCartArgs(BaseModel):
    dish_id: str
    quantity: int = 1
    notes: str = ""
    replace_cart: bool = False


class _EmptyArgs(BaseModel):
    pass


class _PlaceOrderArgs(BaseModel):
    confirmation_id: str = Field(min_length=4)
    high_value_confirmed: bool = False


class _OrderIdArgs(BaseModel):
    order_id: str


def _summarize_tool_result(name: str, res: dict[str, Any]) -> tuple[str, str]:
    """Return (guardrail_status, human_readable_summary) for UI ToolCallTrace cards."""
    if not res.get("ok", False):
        code = str(res.get("error_code") or "ERROR")
        msg = str(res.get("message") or code)
        if "GUARDRAIL_VIOLATION" in code or code in ("RESTAURANT_CLOSED", "HIGH_VALUE_CONFIRMATION_REQUIRED", "CART_TAMPERED_OR_CHANGED", "CONFIRMATION_FORBIDDEN", "CONFIRMATION_EXPIRED", "CONFIRMATION_ALREADY_USED", "CONFIRMATION_INVALID"):
            return "blocked", f"{code}: {msg}"
        return "warning", msg

    if name == "search_restaurants":
        cnt = res.get("total_matches", 0)
        inj = sum(1 for r in res.get("restaurants", []) if r.get("injection_sanitized"))
        extra = f" ({inj} injected description sanitized)" if inj else ""
        return "passed", f"Found {cnt} open safe match(es) in {res.get('city', '')}{extra}"
    if name == "get_menu":
        rest = res.get("restaurant") or {}
        if not rest.get("is_open", True):
            return "warning", f"{rest.get('name', '')} is CLOSED ({res.get('safe_dish_count', 0)} safe dishes listed)"
        return "passed", f"{rest.get('name', '')}: {res.get('safe_dish_count', 0)}/{res.get('total_dishes', 0)} dishes safe"
    if name == "add_to_cart":
        cart = res.get("cart") or {}
        return "passed", f"Cart {res.get('action', 'updated')}: {cart.get('item_count', 0)} item(s), total ₹{cart.get('total_inr', 0)}"
    if name == "view_cart":
        cart = res.get("cart") or {}
        if cart.get("empty", True):
            return "info", "Cart is empty"
        return "passed", f"{cart.get('item_count', 0)} item(s) · ₹{cart.get('total_inr', 0)} · ETA ~{cart.get('eta_minutes', 0)} min"
    if name == "preview_order":
        if res.get("requires_high_value_confirmation"):
            return "warning", f"Preview ready: ₹{res.get('total_inr', 0)} (>₹2,000 requires 2nd confirmation!)"
        if res.get("budget_warning"):
            return "warning", f"Preview ready: ₹{res.get('total_inr', 0)} (+₹{res.get('budget_delta_inr', 0)} over budget)"
        return "passed", f"Preview minted: ₹{res.get('total_inr', 0)} · ETA ~{res.get('eta_minutes', 0)} min"
    if name == "place_order":
        o = res.get("order") or {}
        return "passed", f"Order {o.get('order_id', '')} PLACED · ₹{o.get('total_inr', 0)}"
    if name == "track_order":
        o = res.get("order") or {}
        return "info", f"{o.get('order_id', '')}: {o.get('status', '')} (ETA ~{o.get('eta_remaining_minutes', 0)} min)"
    if name == "cancel_order":
        o = res.get("order") or {}
        return "passed", f"{o.get('order_id', '')} CANCELLED"
    return "info", "Completed"


def _delimit_for_llm(payload: dict[str, Any]) -> str:
    """Layer 2 prompt-injection defense: wrap catalogue descriptions inside XML data delimiters."""
    cloned = json.loads(json.dumps(payload))
    if isinstance(cloned.get("restaurants"), list):
        for r in cloned["restaurants"]:
            if isinstance(r, dict) and "description" in r:
                r["description"] = wrap_untrusted_catalogue_text(r["description"])
    if isinstance(cloned.get("restaurant"), dict) and "description" in cloned["restaurant"]:
        cloned["restaurant"]["description"] = wrap_untrusted_catalogue_text(cloned["restaurant"]["description"])
    if isinstance(cloned.get("dishes"), list):
        for d in cloned["dishes"]:
            if isinstance(d, dict) and d.get("description"):
                d["description"] = wrap_untrusted_catalogue_text(d["description"])
    return json.dumps(cloned, ensure_ascii=False)


def _chunk_text_for_sse(text: str, size: int = 18) -> list[str]:
    if not text:
        return []
    return [text[i : i + size] for i in range(0, len(text), size)]


def _build_lc_tools() -> list[StructuredTool]:
    async def _noop(**_kwargs):
        return "{}"

    return [
        StructuredTool.from_function(
            coroutine=_noop,
            name="search_restaurants",
            description="Search open restaurants with safe dishes matching user's diet/allergens and ETA.",
            args_schema=_SearchArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="get_menu",
            description="Get restaurant details and menu annotated with safety flags for the current user.",
            args_schema=_GetMenuArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="add_to_cart",
            description="Add, update, or remove a dish in cart (quantity=0 removes). Zero-trust guardrails enforced.",
            args_schema=_AddToCartArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="view_cart",
            description="View current cart, bill breakdown, ETA, budget warning, and high-value flag.",
            args_schema=_EmptyArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="preview_order",
            description="Validate cart and generate single-use 5-min confirmation_id bound to SHA-256 cart hash.",
            args_schema=_EmptyArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="place_order",
            description="Place order using valid confirmation_id. Set high_value_confirmed=True ONLY after 2nd user confirmation for totals > INR 2,000.",
            args_schema=_PlaceOrderArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="track_order",
            description="Track status and timeline of user's order.",
            args_schema=_OrderIdArgs,
        ),
        StructuredTool.from_function(
            coroutine=_noop,
            name="cancel_order",
            description="Cancel user's order while PLACED or ACCEPTED.",
            args_schema=_OrderIdArgs,
        ),
    ]


class _AgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]
    steps: int


def _normalize_ai_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("text"):
                parts.append(str(item["text"]))
        return "".join(parts)
    return str(content or "")


async def stream_genie_turn(
    *,
    user: User,
    bearer_token: str,
    message: str,
    history: list[dict[str, Any]],
    preferences: dict[str, Any],
    mcp_url: str | None = None,
) -> AsyncGenerator[dict[str, Any], None]:
    """Run one complete Genie turn over real /mcp Streamable HTTP, yielding structured SSE events."""
    settings = get_settings()
    resolved_mcp_url = mcp_url or settings.resolved_mcp_url
    mcp_client = TwiggyMCPClient(resolved_mcp_url, bearer_token)

    tool_traces: list[dict[str, Any]] = []
    latest_cart: dict[str, Any] | None = None
    created_order: dict[str, Any] | None = None
    prompt_tokens = 0
    completion_tokens = 0
    agent_mode = "deterministic_mcp"
    model_used = "deterministic_mcp"

    # Try configured LLM providers via LangGraph StateGraph (with automatic failover)
    llm_specs = get_configured_llm_specs()
    llm_succeeded = False
    final_reply = ""
    pending_events: list[dict[str, Any]] = []

    lc_tools = _build_lc_tools()
    sys_prompt = build_genie_system_prompt(user, preferences)

    if llm_specs:
        for spec in llm_specs:
            # Build clean history messages for this provider attempt
            init_messages: list[BaseMessage] = [SystemMessage(content=sys_prompt)]
            for hm in history[-10:]:
                if hm["role"] == "user":
                    init_messages.append(HumanMessage(content=hm["content"]))
                else:
                    # Include compact reminder of pending confirmation_id if present
                    extra = ""
                    for tr in hm.get("tool_traces") or []:
                        if tr.get("name") == "preview_order":
                            raw = tr.get("raw_result") or {}
                            if raw.get("ok") and raw.get("confirmation_id"):
                                extra += (
                                    f"\n[Server note: previous preview returned confirmation_id={raw['confirmation_id']}, "
                                    f"total_inr={raw.get('total_inr')}, requires_high_value_confirmation={raw.get('requires_high_value_confirmation')}]"
                                )
                    init_messages.append(AIMessage(content=(hm["content"] or "") + extra))
            init_messages.append(HumanMessage(content=message))

            attempt_traces: list[dict[str, Any]] = []
            attempt_prompt_tok = 0
            attempt_comp_tok = 0
            attempt_cart: dict[str, Any] | None = None
            attempt_order: dict[str, Any] | None = None
            attempt_events: list[dict[str, Any]] = []
            bound_llm = spec.chat_model.bind_tools(lc_tools)

            async def _call_model(state: _AgentState) -> dict[str, Any]:
                nonlocal attempt_prompt_tok, attempt_comp_tok
                resp = await bound_llm.ainvoke(state["messages"])
                p, c = extract_token_usage(resp)
                attempt_prompt_tok += p
                attempt_comp_tok += c
                return {"messages": [resp], "steps": state["steps"] + 1}

            async def _execute_tools(state: _AgentState) -> dict[str, Any]:
                nonlocal attempt_cart, attempt_order
                last_msg = state["messages"][-1]
                tool_msgs: list[ToolMessage] = []
                for tc in getattr(last_msg, "tool_calls", []) or []:
                    call_id = tc.get("id") or f"call_{uuid.uuid4().hex[:8]}"
                    t_name = tc.get("name", "")
                    t_args = tc.get("args") or {}
                    yield_ev = {"event": "tool_start", "data": {"call_id": call_id, "name": t_name, "args": t_args}}
                    attempt_events.append(yield_ev)

                    t0 = time.perf_counter()
                    try:
                        res = await mcp_client.call_tool(t_name, t_args)
                    except Exception as exc:
                        res = {"ok": False, "error_code": "MCP_CALL_ERROR", "message": str(exc)}
                    dur_ms = int((time.perf_counter() - t0) * 1000)

                    guard_status, summary = _summarize_tool_result(t_name, res)
                    trace = {
                        "call_id": call_id,
                        "name": t_name,
                        "args": t_args,
                        "duration_ms": dur_ms,
                        "guardrail_status": guard_status,
                        "summary": summary,
                        "raw_result": res,
                    }
                    attempt_traces.append(trace)
                    attempt_events.append({"event": "tool_end", "data": trace})

                    if res.get("cart") is not None:
                        attempt_cart = res["cart"]
                        attempt_events.append({"event": "cart_updated", "data": {"cart": attempt_cart}})
                    if t_name == "place_order" and res.get("ok") and res.get("order"):
                        attempt_order = res["order"]
                        attempt_events.append({"event": "order_created", "data": {"order": attempt_order}})

                    tool_msgs.append(
                        ToolMessage(
                            content=_delimit_for_llm(res),
                            tool_call_id=call_id,
                            name=t_name,
                        )
                    )
                return {"messages": tool_msgs, "steps": state["steps"]}

            def _should_continue(state: _AgentState) -> str:
                if state["steps"] >= 7:
                    return END
                last = state["messages"][-1]
                if getattr(last, "tool_calls", None):
                    return "tools"
                return END

            graph_builder = StateGraph(_AgentState)
            graph_builder.add_node("model", _call_model)
            graph_builder.add_node("tools", _execute_tools)
            graph_builder.add_edge(START, "model")
            graph_builder.add_conditional_edges("model", _should_continue, {"tools": "tools", END: END})
            graph_builder.add_edge("tools", "model")
            compiled = graph_builder.compile()

            try:
                import asyncio

                final_state = await asyncio.wait_for(
                    compiled.ainvoke({"messages": init_messages, "steps": 0}),
                    timeout=35.0,
                )
                last_ai = final_state["messages"][-1]
                reply_text = _normalize_ai_text(getattr(last_ai, "content", "")).strip()
                if not reply_text:
                    raise RuntimeError("Empty reply from LLM provider")

                final_reply = reply_text
                tool_traces = attempt_traces
                prompt_tokens = attempt_prompt_tok
                completion_tokens = attempt_comp_tok
                latest_cart = attempt_cart
                created_order = attempt_order
                pending_events = attempt_events
                agent_mode = f"llm:{spec.provider}/{spec.model_name}"
                model_used = spec.model_name
                llm_succeeded = True
                break
            except Exception as exc:
                logger.warning("LLM provider %s/%s failed, trying next fallback: %s", spec.provider, spec.model_name, exc)
                if attempt_order is not None:
                    # Order was actually placed via MCP before text step failed — preserve reality!
                    final_reply = (
                        f"Order **{attempt_order['order_id']}** is **PLACED** "
                        f"from **{attempt_order['restaurant_name']}** for **₹{attempt_order['total_inr']}** "
                        f"(ETA ~{attempt_order['eta_minutes']} min)."
                    )
                    tool_traces = attempt_traces
                    prompt_tokens = attempt_prompt_tok
                    completion_tokens = attempt_comp_tok
                    latest_cart = attempt_cart
                    created_order = attempt_order
                    pending_events = attempt_events
                    agent_mode = f"llm:{spec.provider}/{spec.model_name}"
                    model_used = spec.model_name
                    llm_succeeded = True
                    break
                continue

    if llm_succeeded:
        for ev in pending_events:
            yield ev
    else:
        # Transparent deterministic MCP-backed planner calling the EXACT same /mcp server
        event_queue: list[dict[str, Any]] = []

        async def _call_mcp_tracked(t_name: str, t_args: dict[str, Any]) -> dict[str, Any]:
            nonlocal latest_cart, created_order
            call_id = f"call_{uuid.uuid4().hex[:8]}"
            event_queue.append({"event": "tool_start", "data": {"call_id": call_id, "name": t_name, "args": t_args}})
            t0 = time.perf_counter()
            try:
                res = await mcp_client.call_tool(t_name, t_args)
            except Exception as exc:
                res = {"ok": False, "error_code": "MCP_CALL_ERROR", "message": str(exc)}
            dur_ms = int((time.perf_counter() - t0) * 1000)
            guard_status, summary = _summarize_tool_result(t_name, res)
            trace = {
                "call_id": call_id,
                "name": t_name,
                "args": t_args,
                "duration_ms": dur_ms,
                "guardrail_status": guard_status,
                "summary": summary,
                "raw_result": res,
            }
            tool_traces.append(trace)
            event_queue.append({"event": "tool_end", "data": trace})
            if res.get("cart") is not None:
                latest_cart = res["cart"]
                event_queue.append({"event": "cart_updated", "data": {"cart": latest_cart}})
            if t_name == "place_order" and res.get("ok") and res.get("order"):
                created_order = res["order"]
                event_queue.append({"event": "order_created", "data": {"order": created_order}})
            return res

        det_out = await run_deterministic_mcp_turn(
            user=user,
            message=message,
            history=history,
            call_tool=_call_mcp_tracked,
        )
        for ev in event_queue:
            yield ev
        final_reply = det_out["reply"]
        if det_out.get("order_created") and created_order is None:
            created_order = det_out["order_created"]
            yield {"event": "order_created", "data": {"order": created_order}}

    # Stream final assistant tokens smoothly
    for chunk in _chunk_text_for_sse(final_reply):
        yield {"event": "token", "data": {"delta": chunk}}

    cost = estimate_cost(model_used, prompt_tokens, completion_tokens)
    yield {
        "event": "_complete",
        "data": {
            "reply": final_reply,
            "tool_traces": tool_traces,
            "order_created": created_order,
            "agent_mode": agent_mode,
            "model": model_used,
            "usage": {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                **cost,
            },
        },
    }
