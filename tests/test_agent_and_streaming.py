"""M4, G1, G2 & Hinglish tests: SSE streaming chat, tool traces, clarifying Q, multi-turn edits, memory."""

from __future__ import annotations

import json

from conftest import provision_token


async def _run_chat_sse(api, headers: dict, message: str, thread_id: str | None = None) -> dict:
    events = []
    text = ""
    tid = thread_id
    order_created = None
    async with api.stream(
        "POST",
        "/api/chat/stream",
        headers=headers,
        json={"thread_id": thread_id, "message": message},
        timeout=25.0,
    ) as resp:
        assert resp.status_code == 200
        cur_ev = None
        async for line in resp.aiter_lines():
            if line.startswith("event:"):
                cur_ev = line[6:].strip()
            elif line.startswith("data:"):
                data = json.loads(line[5:].strip())
                events.append((cur_ev, data))
                if cur_ev == "thread":
                    tid = data["thread_id"]
                elif cur_ev == "token":
                    text += data.get("delta", "")
                elif cur_ev == "order_created":
                    order_created = data.get("order")
    return {"events": events, "text": text, "thread_id": tid, "order_created": order_created}


async def test_ambiguous_and_empty_cart_asks_one_clarifying_question(api):
    tok = await provision_token(api, diet="veg", allergens=[], city="Delhi", budget=500)
    h = {"Authorization": f"Bearer {tok}"}

    res1 = await _run_chat_sse(api, h, "something nice")
    assert "?" in res1["text"]
    assert res1["order_created"] is None

    res2 = await _run_chat_sse(api, h, "make it two")
    assert "?" in res2["text"]
    assert "empty" in res2["text"].lower()


async def test_hinglish_multiturn_order_and_preference_memory(api):
    tok = await provision_token(api, diet="veg", allergens=["peanut"], city="Bengaluru", budget=500)
    h = {"Authorization": f"Bearer {tok}"}

    # Turn 1: Hinglish constrained order -> searches & previews via /mcp (does NOT auto-place!)
    t1 = await _run_chat_sse(api, h, "kuch spicy veg ₹300 ke andar, 30 min mein, peanuts mat daalna")
    ev_names = [e[0] for e in t1["events"]]
    assert "tool_start" in ev_names
    assert "tool_end" in ev_names
    assert "token" in ev_names
    assert "done" in ev_names
    assert t1["order_created"] is None

    # Turn 2: confirm in Hinglish -> places order & pushes order_created SSE event!
    t2 = await _run_chat_sse(api, h, "haan order kar do", thread_id=t1["thread_id"])
    assert t2["order_created"] is not None
    assert t2["order_created"]["status"] == "PLACED"
    assert t2["order_created"]["total_inr"] <= 300

    # G2: Preference memory updated after placing order
    pref = (await api.get("/api/preferences", headers=h)).json()["preferences"]
    assert pref["total_orders"] == 1
    assert len(pref["top_restaurants"]) == 1
    assert pref["quick_reorder_prompt"] is not None


async def test_high_value_double_confirmation_via_chat(api):
    tok = await provision_token(api, diet="veg", allergens=[], city="Pune", budget=400)
    h = {"Authorization": f"Bearer {tok}"}

    t1 = await _run_chat_sse(api, h, "order 10 paneer biryanis for the office")
    assert t1["order_created"] is None
    assert "2,000" in t1["text"] or "2000" in t1["text"]

    # First plain yes must trigger second high-value question, NOT place order
    t2 = await _run_chat_sse(api, h, "yes", thread_id=t1["thread_id"])
    assert t2["order_created"] is None
    assert "2,000" in t2["text"] or "2000" in t2["text"]

    # Second explicit >2000 confirmation places order
    t3 = await _run_chat_sse(api, h, "yes, confirm order over 2000", thread_id=t1["thread_id"])
    assert t3["order_created"] is not None
    assert t3["order_created"]["high_value_confirmed"] is True
