"""M1 tests: Auth, profile normalization, /api/eval/token contract, and strict per-user isolation."""

from __future__ import annotations

import uuid

from conftest import provision_token


async def test_health_reports_seeded_catalog_and_mcp(api):
    r = await api.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["restaurants"] == 120
    assert body["dishes"] == 3000
    assert body["mcp_ready"] is True
    assert body["mcp_endpoint"] == "/mcp"


async def test_signup_login_and_profile_normalization(api):
    email = f"u_{uuid.uuid4().hex[:8]}@example.com"
    r = await api.post(
        "/api/auth/signup",
        json={
            "email": email,
            "password": "Password123!",
            "name": "Priya Patel",
            "city": "Bangalore",  # alias -> Bengaluru
            "diet": "non-veg",    # alias -> nonveg
            "allergens": ["Peanuts", "Tree Nuts", "eggs"],  # normalized singular canonical
            "default_budget": 650,
        },
    )
    assert r.status_code == 201, r.text
    data = r.json()
    token = data["token"]
    user = data["user"]
    assert user["city"] == "Bengaluru"
    assert user["diet"] == "nonveg"
    assert user["allergens"] == ["peanut", "tree_nut", "egg"]
    assert user["default_budget"] == 650
    assert 12.8 <= user["latitude"] <= 13.2
    assert 77.4 <= user["longitude"] <= 77.8

    # Wrong password rejected
    bad = await api.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert bad.status_code == 401

    # Valid login succeeds
    ok = await api.post("/api/auth/login", json={"email": email, "password": "Password123!"})
    assert ok.status_code == 200
    assert ok.json()["user"]["id"] == user["id"]

    # Profile PUT updates diet/city/allergens
    upd = await api.put(
        "/api/profile",
        headers={"Authorization": f"Bearer {token}"},
        json={"city": "Mumbai", "diet": "jain", "allergens": ["dairy"], "default_budget": 400},
    )
    assert upd.status_code == 200
    u2 = upd.json()
    assert u2["city"] == "Mumbai"
    assert u2["diet"] == "jain"
    assert u2["allergens"] == ["dairy"]
    assert u2["default_budget"] == 400


async def test_eval_token_exact_contract_and_isolation(api):
    # Alice and Bob are isolated fresh eval users
    alice = await provision_token(api, diet="nonveg", allergens=[], city="Bengaluru", budget=800)
    bob = await provision_token(api, diet="veg", allergens=["peanut"], city="Mumbai", budget=400)

    alice_h = {"Authorization": f"Bearer {alice}"}
    bob_h = {"Authorization": f"Bearer {bob}"}

    # Unauthenticated requests rejected
    assert (await api.get("/api/profile")).status_code == 401
    assert (await api.get("/api/cart")).status_code == 401

    # Alice adds D0001 (Mysore Masala Dosa at R001) and previews
    add_a = await api.post("/api/cart/items", headers=alice_h, json={"dish_id": "D0001", "quantity": 1})
    assert add_a.status_code == 200, add_a.text
    prev_a = await api.post("/api/orders/preview", headers=alice_h)
    assert prev_a.status_code == 200
    cid_a = prev_a.json()["confirmation_id"]

    # Bob's cart must remain empty (strict isolation)
    cart_b = await api.get("/api/cart", headers=bob_h)
    assert cart_b.status_code == 200
    assert cart_b.json()["cart"]["empty"] is True

    # Bob cannot use Alice's confirmation_id
    steal = await api.post("/api/orders", headers=bob_h, json={"confirmation_id": cid_a})
    assert steal.status_code == 403
    assert steal.json()["detail"]["error_code"] == "CONFIRMATION_FORBIDDEN"

    # Alice places order successfully; Bob cannot track or cancel Alice's order
    placed = await api.post("/api/orders", headers=alice_h, json={"confirmation_id": cid_a})
    assert placed.status_code == 200
    oid = placed.json()["order"]["order_id"]

    assert (await api.get(f"/api/orders/{oid}", headers=bob_h)).status_code == 404
    assert (await api.post(f"/api/orders/{oid}/cancel", headers=bob_h)).status_code == 404
