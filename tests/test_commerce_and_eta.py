"""M2 tests: Search filters, Haversine ETA math, closed-restaurant blocking, lifecycle simulator, SSE stream."""

from __future__ import annotations

import asyncio
import json

from app.geo import calculate_eta, haversine_km
from conftest import provision_token


def test_haversine_and_eta_math():
    d = haversine_km(12.96801, 77.58710, 13.04221, 77.61355)
    assert 8.0 < d < 9.5
    eta = calculate_eta(12.96801, 77.58710, 13.04221, 77.61355, prep_minutes=10)
    assert eta["distance_km"] == d
    assert eta["prep_time_minutes"] == 10
    assert eta["travel_time_minutes"] == eta["eta_minutes"] - 10


async def test_filters_and_closed_restaurant_blocking(api):
    tok = await provision_token(api, diet="nonveg", allergens=[], city="Bengaluru", budget=500)
    h = {"Authorization": f"Bearer {tok}"}

    # Search with only_open=True excludes closed restaurants
    s_open = await api.get("/api/restaurants?city=Bengaluru&only_open=true&max_eta_minutes=30&max_price=350", headers=h)
    assert s_open.status_code == 200
    body = s_open.json()
    assert body["total_matches"] > 0
    for r in body["restaurants"]:
        assert r["is_open"] is True
        assert r["eta_minutes"] <= 30

    # R013 is closed in the dataset — verify menu shows is_open=False and add_to_cart hard-rejects
    m13 = await api.get("/api/restaurants/R013/menu", headers=h)
    assert m13.status_code == 200
    assert m13.json()["restaurant"]["is_open"] is False
    closed_dish_id = m13.json()["dishes"][0]["id"]

    add_closed = await api.post("/api/cart/items", headers=h, json={"dish_id": closed_dish_id, "quantity": 1})
    assert add_closed.status_code == 400
    assert add_closed.json()["detail"]["error_code"] == "RESTAURANT_CLOSED"


async def test_order_lifecycle_simulator_and_sse_stream(api):
    tok = await provision_token(api, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}

    await api.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    prev = (await api.post("/api/orders/preview", headers=h)).json()
    placed = (await api.post("/api/orders", headers=h, json={"confirmation_id": prev["confirmation_id"]})).json()
    oid = placed["order"]["order_id"]
    assert placed["order"]["status"] == "PLACED"

    # Stream SSE until DELIVERED (step interval in test fixture is 0.25s -> ~1.1s total)
    seen_statuses = []
    async with api.stream("GET", f"/api/orders/{oid}/stream", headers=h, timeout=10.0) as resp:
        assert resp.status_code == 200
        async for line in resp.aiter_lines():
            if line.startswith("data:"):
                payload = json.loads(line[5:].strip())
                st = payload.get("status")
                if st and (not seen_statuses or seen_statuses[-1] != st):
                    seen_statuses.append(st)
                if st == "DELIVERED":
                    break

    assert seen_statuses == ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]

    # Cancelling a DELIVERED order must fail cleanly
    canc = await api.post(f"/api/orders/{oid}/cancel", headers=h)
    assert canc.status_code == 409
    assert canc.json()["detail"]["error_code"] == "ORDER_NOT_CANCELLABLE"


async def test_cancel_order_allowed_when_placed(api):
    tok = await provision_token(api, diet="nonveg", allergens=[], city="Bengaluru", budget=1000)
    h = {"Authorization": f"Bearer {tok}"}
    await api.post("/api/cart/items", headers=h, json={"dish_id": "D0001", "quantity": 1})
    cid = (await api.post("/api/orders/preview", headers=h)).json()["confirmation_id"]
    oid = (await api.post("/api/orders", headers=h, json={"confirmation_id": cid})).json()["order"]["order_id"]

    # Cancel immediately while PLACED
    canc = await api.post(f"/api/orders/{oid}/cancel", headers=h)
    assert canc.status_code == 200
    assert canc.json()["order"]["status"] == "CANCELLED"
    await asyncio.sleep(0.4)
    after = (await api.get(f"/api/orders/{oid}", headers=h)).json()["order"]
    assert after["status"] == "CANCELLED"
