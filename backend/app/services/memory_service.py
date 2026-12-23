"""Preference memory derived from past orders (G2)."""

from __future__ import annotations

from collections import Counter
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Order, UserPreference, utcnow


async def rebuild_user_preferences(db: AsyncSession, user_id: str) -> dict[str, Any]:
    stmt = (
        select(Order)
        .options(selectinload(Order.restaurant), selectinload(Order.items))
        .where(Order.user_id == user_id, Order.status != "CANCELLED")
        .order_by(Order.created_at.desc())
    )
    orders = list((await db.execute(stmt)).scalars().all())
    if not orders:
        return {
            "total_orders": 0,
            "avg_spend_inr": 0,
            "typical_spice_level": None,
            "top_restaurants": [],
            "frequent_dishes": [],
            "quick_reorder_prompt": None,
        }

    rest_counter: Counter[tuple[str, str]] = Counter()
    dish_counter: Counter[tuple[str, str, str, str, int]] = Counter()
    spice_weighted_sum = 0.0
    spice_weight = 0
    total_spend = 0

    for order in orders:
        total_spend += order.total_inr
        rest_name = order.restaurant.name if order.restaurant else order.restaurant_id
        rest_counter[(order.restaurant_id, rest_name)] += 1
        for item in order.items:
            dish_counter[(item.dish_id, item.dish_name, order.restaurant_id, rest_name, item.unit_price_inr)] += item.quantity
            spice_weighted_sum += float(item.spice_level) * item.quantity
            spice_weight += item.quantity

    top_restaurants = [
        {"restaurant_id": rid, "name": rname, "order_count": cnt}
        for (rid, rname), cnt in rest_counter.most_common(3)
    ]
    frequent_dishes = [
        {
            "dish_id": did,
            "name": dname,
            "restaurant_id": rid,
            "restaurant_name": rname,
            "price_inr": price,
            "total_qty": cnt,
        }
        for (did, dname, rid, rname, price), cnt in dish_counter.most_common(5)
    ]
    avg_spend = round(total_spend / len(orders))
    typical_spice = round(spice_weighted_sum / spice_weight, 1) if spice_weight > 0 else None

    pref = await db.get(UserPreference, user_id)
    if pref is None:
        pref = UserPreference(user_id=user_id)
        db.add(pref)
    pref.top_restaurants = top_restaurants
    pref.frequent_dishes = frequent_dishes
    pref.typical_spice_level = typical_spice
    pref.avg_spend_inr = avg_spend
    pref.total_orders = len(orders)
    pref.updated_at = utcnow()
    await db.commit()

    quick_prompt = None
    if frequent_dishes and top_restaurants:
        top_d = frequent_dishes[0]
        quick_prompt = f"Your usual {top_d['name']} from {top_d['restaurant_name']}?"

    return {
        "total_orders": len(orders),
        "avg_spend_inr": avg_spend,
        "typical_spice_level": typical_spice,
        "top_restaurants": top_restaurants,
        "frequent_dishes": frequent_dishes,
        "quick_reorder_prompt": quick_prompt,
    }


async def get_user_preferences(db: AsyncSession, user_id: str) -> dict[str, Any]:
    pref = await db.get(UserPreference, user_id)
    if pref is None or pref.total_orders == 0:
        return await rebuild_user_preferences(db, user_id)

    quick_prompt = None
    if pref.frequent_dishes:
        top_d = pref.frequent_dishes[0]
        quick_prompt = f"Your usual {top_d['name']} from {top_d['restaurant_name']}?"

    return {
        "total_orders": pref.total_orders,
        "avg_spend_inr": pref.avg_spend_inr,
        "typical_spice_level": pref.typical_spice_level,
        "top_restaurants": pref.top_restaurants or [],
        "frequent_dishes": pref.frequent_dishes or [],
        "quick_reorder_prompt": quick_prompt,
    }


def format_preference_context_summary(pref: dict[str, Any]) -> str:
    if not pref or pref.get("total_orders", 0) == 0:
        return "No past orders yet."
    rests = ", ".join(f"{r['name']} ({r['order_count']}x)" for r in pref.get("top_restaurants", [])[:3])
    dishes = ", ".join(f"{d['name']} ({d['total_qty']}x)" for d in pref.get("frequent_dishes", [])[:3])
    spice = pref.get("typical_spice_level")
    spice_str = f"{spice}/5" if spice is not None else "unknown"
    return (
        f"Past orders: {pref['total_orders']} | Avg spend: INR {pref['avg_spend_inr']} | "
        f"Typical spice: {spice_str} | Top restaurants: {rests or 'none'} | Frequent dishes: {dishes or 'none'}"
    )
