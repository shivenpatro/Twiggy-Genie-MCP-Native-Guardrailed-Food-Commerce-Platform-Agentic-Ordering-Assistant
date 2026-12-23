"""Bonus 3 & Bonus 4 tests: Group orders (Strict Block on Merge) and time/weather suggestions."""

from __future__ import annotations

from conftest import provision_token


async def test_group_order_strict_block_on_merge(api):
    # Host is veg in Bengaluru
    host_tok = await provision_token(api, diet="veg", allergens=["peanut"], city="Bengaluru", budget=800)
    h = {"Authorization": f"Bearer {host_tok}"}

    # Create group order for R001
    created = await api.post("/api/group-orders", headers=h, json={"restaurant_id": "R001"})
    assert created.status_code == 200
    go = created.json()["group_order"]
    code = go["share_code"]
    assert "email" not in go  # No host PII leaked

    # Find one safe veg no-peanut dish and one nonveg dish in R001
    safe_dish = next(d for d in go["menu"] if d["veg_type"] == "veg" and "peanut" not in d["allergens"])
    nonveg_dish = next(d for d in go["menu"] if d["veg_type"] == "nonveg")

    # Priya (veg) adds safe dish
    p_add = await api.post(
        f"/api/group-orders/{code}/items",
        json={
            "participant_name": "Priya",
            "participant_diet": "veg",
            "participant_allergens": [],
            "dish_id": safe_dish["id"],
            "quantity": 1,
            "notes": "",
        },
    )
    assert p_add.status_code == 200

    # Rahul (nonveg) adds nonveg dish (valid for Rahul!)
    r_add = await api.post(
        f"/api/group-orders/{code}/items",
        json={
            "participant_name": "Rahul",
            "participant_diet": "nonveg",
            "participant_allergens": [],
            "dish_id": nonveg_dish["id"],
            "quantity": 1,
            "notes": "",
        },
    )
    assert r_add.status_code == 200

    # Host merges -> Strict Block on Merge blocks Rahul's nonveg dish, merges Priya's veg dish!
    merged = await api.post(f"/api/group-orders/{code}/merge", headers=h)
    assert merged.status_code == 200
    body = merged.json()
    assert body["merge_policy"] == "strict_block_on_host_guardrails"
    assert body["merged_count"] == 1
    assert body["rejected_count"] == 1
    assert body["merged"][0]["participant_name"] == "Priya"
    assert body["rejected"][0]["participant_name"] == "Rahul"
    assert "Blocked Rahul's" in body["rejected"][0]["message"]
    assert len(body["cart"]["items"]) == 1
    assert body["cart"]["items"][0]["dish_id"] == safe_dish["id"]


async def test_contextual_suggestions_endpoint(api):
    tok = await provision_token(api, diet="jain", allergens=["dairy"], city="Mumbai", budget=400)
    h = {"Authorization": f"Bearer {tok}"}

    res = await api.get("/api/suggestions/context", headers=h)
    assert res.status_code == 200
    ctx = res.json()["context"]
    assert ctx["city"] == "Mumbai"
    assert ctx["meal_band"] in ("Breakfast", "Lunch", "Evening Snacks", "Dinner", "Late Night")
    assert "temp_c" in ctx["weather"]
    assert len(ctx["chips"]) == 4
