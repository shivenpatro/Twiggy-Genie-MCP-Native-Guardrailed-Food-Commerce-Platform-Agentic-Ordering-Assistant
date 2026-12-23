"""Shared-link Group Ordering service (Bonus 3) with Strict Block on Merge guardrails."""

from __future__ import annotations

import secrets
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.constants import normalize_allergens, normalize_diet
from app.guardrails import (
    check_allergen_conflicts,
    check_diet_conflict,
    check_restaurant_open,
    sanitize_untrusted_text,
    validate_dish_safety,
)
from app.models import Dish, GroupOrder, GroupOrderItem, Restaurant, User
from app.services.cart_service import add_to_cart_service, get_cart_rows, serialize_cart_rows


async def create_group_order_service(
    db: AsyncSession,
    host: User,
    restaurant_id: str | None = None,
) -> dict[str, Any]:
    target_rid = (restaurant_id or "").strip().upper()
    if not target_rid:
        cart_rows = await get_cart_rows(db, host.id)
        if not cart_rows:
            return {
                "ok": False,
                "error_code": "RESTAURANT_REQUIRED",
                "message": "Provide a restaurant_id or add at least one item to your cart before creating a group order.",
            }
        target_rid = cart_rows[0].restaurant_id

    rest = await db.get(Restaurant, target_rid)
    if rest is None:
        return {"ok": False, "error_code": "RESTAURANT_NOT_FOUND", "message": f"Restaurant '{target_rid}' not found."}
    closed_err = check_restaurant_open(rest)
    if closed_err is not None:
        return closed_err.to_dict()

    share_code = secrets.token_urlsafe(6).replace("-", "").replace("_", "")[:8].upper()
    group = GroupOrder(
        id=f"grp_{uuid.uuid4().hex[:14]}",
        share_code=share_code,
        host_user_id=host.id,
        restaurant_id=rest.id,
        status="OPEN",
    )
    db.add(group)
    await db.commit()
    return await get_group_order_public_service(db, share_code)


async def get_group_order_public_service(db: AsyncSession, share_code: str) -> dict[str, Any]:
    """Public share-code reader — intentionally never exposes host email, address, or tokens."""
    code = share_code.strip().upper()
    stmt = (
        select(GroupOrder)
        .options(
            selectinload(GroupOrder.restaurant).selectinload(Restaurant.dishes),
            selectinload(GroupOrder.items).selectinload(GroupOrderItem.dish),
        )
        .where(GroupOrder.share_code == code)
    )
    group = (await db.execute(stmt)).scalar_one_or_none()
    if group is None:
        return {"ok": False, "error_code": "GROUP_ORDER_NOT_FOUND", "message": f"Group order '{code}' not found."}

    rest = group.restaurant
    san = sanitize_untrusted_text(rest.description, source_type="restaurant", source_id=rest.id)
    menu = [
        {
            "id": d.id,
            "name": d.name,
            "veg_type": d.veg_type,
            "jain_friendly": d.jain_friendly,
            "spice_level": d.spice_level,
            "allergens": normalize_allergens(d.allergens or []),
            "price": d.price,
            "prep_minutes": d.prep_minutes,
            "rating": d.rating,
        }
        for d in sorted(rest.dishes, key=lambda x: x.id)
    ]

    participants: dict[str, list[dict[str, Any]]] = {}
    items_out: list[dict[str, Any]] = []
    subtotal = 0
    for gi in group.items:
        line_total = gi.dish.price * gi.quantity
        subtotal += line_total
        entry = {
            "id": gi.id,
            "participant_name": gi.participant_name,
            "participant_diet": gi.participant_diet,
            "participant_allergens": list(gi.participant_allergens or []),
            "dish_id": gi.dish_id,
            "dish_name": gi.dish.name,
            "veg_type": gi.dish.veg_type,
            "allergens": normalize_allergens(gi.dish.allergens or []),
            "unit_price_inr": gi.dish.price,
            "quantity": gi.quantity,
            "line_total_inr": line_total,
            "notes": gi.notes,
        }
        items_out.append(entry)
        participants.setdefault(gi.participant_name, []).append(entry)

    return {
        "ok": True,
        "group_order": {
            "id": group.id,
            "share_code": group.share_code,
            "status": group.status,
            "created_at": group.created_at.isoformat(),
            "restaurant": {
                "id": rest.id,
                "name": rest.name,
                "city": rest.city,
                "cuisine": rest.cuisine,
                "description": san.sanitized_text,
                "rating": rest.rating,
                "is_open": rest.is_open,
                "open_hours": rest.open_hours,
            },
            "items": items_out,
            "participants": participants,
            "subtotal_inr": subtotal,
            "item_count": sum(i["quantity"] for i in items_out),
            "menu": menu,
        },
    }


async def add_group_order_item_service(
    db: AsyncSession,
    share_code: str,
    *,
    participant_name: str,
    participant_diet: str,
    participant_allergens: list[str],
    dish_id: str,
    quantity: int = 1,
    notes: str = "",
) -> dict[str, Any]:
    code = share_code.strip().upper()
    stmt = select(GroupOrder).options(selectinload(GroupOrder.restaurant)).where(GroupOrder.share_code == code)
    group = (await db.execute(stmt)).scalar_one_or_none()
    if group is None:
        return {"ok": False, "error_code": "GROUP_ORDER_NOT_FOUND", "message": f"Group order '{code}' not found."}
    if group.status != "OPEN":
        return {"ok": False, "error_code": "GROUP_ORDER_CLOSED", "message": "This group order is no longer accepting items."}

    closed_err = check_restaurant_open(group.restaurant)
    if closed_err is not None:
        return closed_err.to_dict()

    norm_dish_id = dish_id.strip().upper()
    dish = await db.get(Dish, norm_dish_id)
    if dish is None or dish.restaurant_id != group.restaurant_id:
        return {
            "ok": False,
            "error_code": "DISH_NOT_IN_RESTAURANT",
            "message": f"Dish '{norm_dish_id}' does not belong to {group.restaurant.name}.",
        }

    try:
        diet = normalize_diet(participant_diet)
    except ValueError:
        diet = "nonveg"
    allergens = normalize_allergens(participant_allergens)

    # Validate against the participant's own stated diet/allergens
    violations = validate_dish_safety(dish, diet, allergens)
    if violations:
        return violations[0].to_dict()

    db.add(
        GroupOrderItem(
            group_order_id=group.id,
            participant_name=participant_name.strip()[:80],
            participant_diet=diet,
            participant_allergens=allergens,
            dish_id=dish.id,
            quantity=max(1, min(20, int(quantity))),
            notes=notes.strip()[:200],
        )
    )
    await db.commit()
    return await get_group_order_public_service(db, code)


async def remove_group_order_item_service(
    db: AsyncSession,
    share_code: str,
    item_id: int,
) -> dict[str, Any]:
    code = share_code.strip().upper()
    group = (await db.execute(select(GroupOrder).where(GroupOrder.share_code == code))).scalar_one_or_none()
    if group is None:
        return {"ok": False, "error_code": "GROUP_ORDER_NOT_FOUND", "message": f"Group order '{code}' not found."}
    item = (
        await db.execute(
            select(GroupOrderItem).where(GroupOrderItem.id == item_id, GroupOrderItem.group_order_id == group.id)
        )
    ).scalar_one_or_none()
    if item is None:
        return {"ok": False, "error_code": "ITEM_NOT_FOUND", "message": "Group order item not found."}
    await db.delete(item)
    await db.commit()
    return await get_group_order_public_service(db, code)


async def merge_group_order_service(
    db: AsyncSession,
    host: User,
    share_code: str,
) -> dict[str, Any]:
    """Strict Block on Merge: strictly enforce HOST's diet & allergen guardrails on every item."""
    code = share_code.strip().upper()
    stmt = (
        select(GroupOrder)
        .options(
            selectinload(GroupOrder.restaurant),
            selectinload(GroupOrder.items).selectinload(GroupOrderItem.dish),
        )
        .where(GroupOrder.share_code == code)
    )
    group = (await db.execute(stmt)).scalar_one_or_none()
    if group is None or group.host_user_id != host.id:
        return {"ok": False, "error_code": "GROUP_ORDER_NOT_FOUND", "message": "Group order not found for this host."}

    closed_err = check_restaurant_open(group.restaurant)
    if closed_err is not None:
        return closed_err.to_dict()

    merged: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []

    for gi in group.items:
        dish = gi.dish
        diet_err = check_diet_conflict(dish, host.diet)
        alg_err = check_allergen_conflicts(dish, host.allergens)
        if diet_err is not None or alg_err is not None:
            err = diet_err or alg_err
            assert err is not None
            conflict_label = (
                f"your {err.details.get('allergen')} allergy"
                if alg_err is not None
                else f"your {host.diet} diet"
            )
            rejected.append(
                {
                    "participant_name": gi.participant_name,
                    "dish_id": dish.id,
                    "dish_name": dish.name,
                    "quantity": gi.quantity,
                    "error_code": err.error_code,
                    "message": (
                        f"Blocked {gi.participant_name}'s {dish.name} — conflicts with {conflict_label}."
                    ),
                }
            )
            continue

        note_tag = f"For {gi.participant_name}" + (f": {gi.notes}" if gi.notes else "")
        res = await add_to_cart_service(
            db,
            host,
            dish_id=dish.id,
            quantity=gi.quantity,
            notes=note_tag,
            replace_cart=False,
        )
        if res.get("ok"):
            merged.append(
                {
                    "participant_name": gi.participant_name,
                    "dish_id": dish.id,
                    "dish_name": dish.name,
                    "quantity": gi.quantity,
                }
            )
        else:
            rejected.append(
                {
                    "participant_name": gi.participant_name,
                    "dish_id": dish.id,
                    "dish_name": dish.name,
                    "quantity": gi.quantity,
                    "error_code": res.get("error_code", "MERGE_ERROR"),
                    "message": res.get("message", "Could not merge item."),
                }
            )

    if merged:
        group.status = "MERGED"
        await db.commit()

    rows = await get_cart_rows(db, host.id)
    return {
        "ok": True,
        "share_code": code,
        "merge_policy": "strict_block_on_host_guardrails",
        "merged_count": len(merged),
        "rejected_count": len(rejected),
        "merged": merged,
        "rejected": rejected,
        "cart": serialize_cart_rows(host, rows),
    }
