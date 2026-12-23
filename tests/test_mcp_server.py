"""M3 tests: Real official MCP 2.x Streamable HTTP client connecting to /mcp."""

from __future__ import annotations

import json
import httpx
from mcp.client.session import ClientSession
from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client

from conftest import provision_token_sync

EXPECTED_TOOLS = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


def _decode(res) -> dict:
    if getattr(res, "structured_content", None):
        return res.structured_content
    return json.loads(res.content[0].text)


async def test_mcp_rejects_missing_or_invalid_bearer(live_server):
    mcp_url = live_server["mcp_url"]
    async with httpx.AsyncClient() as c:
        r1 = await c.post(mcp_url, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
        assert r1.status_code == 401
        r2 = await c.post(
            mcp_url,
            headers={"Authorization": "Bearer totally-invalid-token"},
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        )
        assert r2.status_code == 401


async def test_mcp_exact_8_tools_and_full_lifecycle_plus_tamper_guards(live_server):
    mcp_url = live_server["mcp_url"]
    base_url = live_server["base_url"]
    tok = provision_token_sync(base_url, diet="veg", allergens=["peanut"], city="Bengaluru", budget=600)

    http_client = create_mcp_http_client(headers={"Authorization": f"Bearer {tok}"})
    async with http_client:
        async with streamable_http_client(mcp_url, http_client=http_client) as (r, w):
            async with ClientSession(r, w) as session:
                await session.initialize()
                tools_res = await session.list_tools()
                names = {t.name for t in tools_res.tools}
                assert names == EXPECTED_TOOLS, f"Mismatch: {names}"

                # 1. search_restaurants
                sr = _decode(await session.call_tool("search_restaurants", {"max_price": 400, "max_eta_minutes": 30}))
                assert sr["ok"] is True
                assert sr["total_matches"] > 0

                # 2. get_menu("R001")
                menu = _decode(await session.call_tool("get_menu", {"restaurant_id": "R001"}))
                assert menu["ok"] is True
                assert menu["restaurant"]["id"] == "R001"
                assert len(menu["dishes"]) == 25

                # 3. add_to_cart("D0002") nonveg rejected by MCP guardrail
                bad = await session.call_tool("add_to_cart", {"dish_id": "D0002", "quantity": 1})
                assert bad.is_error is True
                assert "DIET_CONFLICT" in _decode(bad)["error_code"]

                # 4. add_to_cart("D0001") safe veg item succeeds
                added = _decode(await session.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1}))
                assert added["ok"] is True

                # 5. view_cart
                vc = _decode(await session.call_tool("view_cart", {}))
                assert vc["cart"]["item_count"] == 1

                # 6. preview_order mints confirmation_id
                prev = _decode(await session.call_tool("preview_order", {}))
                assert prev["ok"] is True
                cid = prev["confirmation_id"]
                assert cid.startswith("cnf_")

                # 7. Tampering cart post-preview invalidates confirmation_id!
                await session.call_tool("add_to_cart", {"dish_id": "D0001", "quantity": 1})
                tampered = await session.call_tool("place_order", {"confirmation_id": cid})
                assert tampered.is_error is True
                assert _decode(tampered)["error_code"] == "CART_TAMPERED_OR_CHANGED"

                # 8. Fresh preview -> place_order succeeds
                prev2 = _decode(await session.call_tool("preview_order", {}))
                cid2 = prev2["confirmation_id"]
                placed = _decode(await session.call_tool("place_order", {"confirmation_id": cid2}))
                assert placed["ok"] is True
                oid = placed["order"]["order_id"]

                # 9. Reusing confirmation_id rejected
                reused = await session.call_tool("place_order", {"confirmation_id": cid2})
                assert reused.is_error is True
                assert _decode(reused)["error_code"] == "CONFIRMATION_ALREADY_USED"

                # 10. track_order & cancel_order
                tracked = _decode(await session.call_tool("track_order", {"order_id": oid}))
                assert tracked["ok"] is True
                assert tracked["order"]["order_id"] == oid

                cancelled = _decode(await session.call_tool("cancel_order", {"order_id": oid}))
                assert cancelled["ok"] is True
                assert cancelled["order"]["status"] == "CANCELLED"
