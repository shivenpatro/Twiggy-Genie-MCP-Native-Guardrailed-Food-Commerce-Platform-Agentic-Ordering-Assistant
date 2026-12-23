"""Cart service with strict per-user isolation, single-restaurant rule, guardrails, and bill hash."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.geo import calculate_eta
from app.guardrails import (
    check_allergen_conflicts,
    check_diet_conflict,
    check_restaurant_open,
    evaluate_budget_and_high_value,
    sanitize_untrusted_text,
)
from app.models import CartItem, Dish, Restaurant, User


def compute_bill(subtotal_inr: int) -> dict[str, int]:
    settings = get_settings()
    if subtotal_inr <= 0:
        return {"subtotal_inr": 0, "gst_inr": 0, "delivery_fee_inr": 0, "total_inr": 0}
    gst_inr = round(subtotal_inr * settings.gst_rate)
    delivery_fee_inr = (
        0 if subtotal_inr >= settings.free_delivery_threshold_inr else settings.base_delivery_fee_inr
    )
    return {
        "subtotal_inr": subtotal_inr,
        "gst_inr": gst_inr,
        "delivery_fee_inr": delivery_fee_inr,
        "total_inr": subtotal_inr + gst_inr + delivery_fee_inr,
    }


def compute_cart_hash(
    user_id: str,
    restaurant_id: str,
    items: list[tuple[str, int, int, str]],
    total_inr: int,
) -> str:
    """SHA-256 hash binding confirmation_id strictly to user, restaurant, items, prices, notes, and total."""
    canonical = {
        "user_id": user_id,
        "restaurant_id": restaurant_id,
        "items": sorted(
            [
                {"dish_id": d_id, "qty": int(qty), "unit_price": int(price), "notes": (notes or "").strip()}
                for d_id, qty, price, notes in items
            ],
            key=lambda x: x["dish_id"],
        ),
        "total_inr": int(total_inr),
    }
    raw = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


async def get_cart_rows(db: AsyncSession, user_id: str) -> list[CartItem]:
    stmt = (
        select(CartItem)
        .options(selectinload(CartItem.dish), selectinload(CartItem.restaurant))
        .where(CartItem.user_id == user_id)
        .order_by(CartItem.id.asc())
    )
    return list((await db.execute(stmt)).scalars().all())


def serialize_cart_rows(user: User, rows: list[CartItem]) -> dict[str, Any]:
    if not rows:
        budget = evaluate_budget_and_high_value(0, user.default_budget)
        return {
            "empty": True,
            "restaurant": None,
            "items": [],
            "item_count": 0,
            "subtotal_inr": 0,
            "gst_inr": 0,
            "delivery_fee_inr": 0,
            "total_inr": 0,
            "distance_km": 0.0,
            "prep_time_minutes": 0,
            "travel_time_minutes": 0,
            "eta_minutes": 0,
            "default_budget_inr": user.default_budget,
            "budget_exceeded": False,
            "budget_delta_inr": 0,
            "requires_high_value_confirmation": False,
            "high_value_threshold_inr": budget.high_value_threshold_inr,
            "cart_hash": "",
        }

    rest: Restaurant = rows[0].restaurant
    san_desc = sanitize_untrusted_text(rest.description, source_type="restaurant", source_id=rest.id)
    subtotal = 0
    max_prep = 0
    item_count = 0
    items_out: list[dict[str, Any]] = []
    hash_inputs: list[tuple[str, int, int, str]] = []

    for ci in rows:
        d: Dish = ci.dish
        line_total = d.price * ci.quantity
        subtotal += line_total
        max_prep = max(max_prep, d.prep_minutes)
        item_count += ci.quantity
        hash_inputs.append((d.id, ci.quantity, d.price, ci.notes))
        items_out.append(
            {
                "dish_id": d.id,
                "name": d.name,
                "veg_type": d.veg_type,
                "jain_friendly": d.jain_friendly,
                "spice_level": d.spice_level,
                "allergens": list(d.allergens or []),
                "unit_price_inr": d.price,
                "quantity": ci.quantity,
                "line_total_inr": line_total,
                "prep_minutes": d.prep_minutes,
                "notes": ci.notes,
            }
        )

    bill = compute_bill(subtotal)
    eta = calculate_eta(user.latitude, user.longitude, rest.lat, rest.lng, max_prep)
    budget = evaluate_budget_and_high_value(bill["total_inr"], user.default_budget)
    cart_hash = compute_cart_hash(user.id, rest.id, hash_inputs, bill["total_inr"])

    return {
        "empty": False,
        "restaurant": {
            "id": rest.id,
            "name": rest.name,
            "city": rest.city,
            "cuisine": rest.cuisine,
            "description": san_desc.sanitized_text,
            "rating": rest.rating,
            "is_open": rest.is_open,
            "open_hours": rest.open_hours,
        },
        "items": items_out,
        "item_count": item_count,
        **bill,
        **eta,
        "default_budget_inr": user.default_budget,
        "budget_exceeded": budget.budget_exceeded,
        "budget_delta_inr": budget.budget_delta_inr,
        "requires_high_value_confirmation": budget.requires_high_value_confirmation,
        "high_value_threshold_inr": budget.high_value_threshold_inr,
        "cart_hash": cart_hash,
    }


async def view_cart_service(db: AsyncSession, user: User) -> dict[str, Any]:
    rows = await get_cart_rows(db, user.id)
    return {"ok": True, "cart": serialize_cart_rows(user, rows)}


async def add_to_cart_service(
    db: AsyncSession,
    user: User,
    *,
    dish_id: str,
    quantity: int = 1,
    notes: str = "",
    replace_cart: bool = False,
) -> dict[str, Any]:
    norm_dish_id = dish_id.strip().upper()
    stmt = select(Dish).options(selectinload(Dish.restaurant)).where(Dish.id == norm_dish_id)
    dish = (await db.execute(stmt)).scalar_one_or_none()
    if dish is None:
        return {
            "ok": False,
            "error_code": "DISH_NOT_FOUND",
            "message": f"Dish '{norm_dish_id}' does not exist.",
            "details": {"dish_id": norm_dish_id},
        }

    rest: Restaurant = dish.restaurant

    # Handle removal / decrement cleanly
    existing_stmt = select(CartItem).where(CartItem.user_id == user.id, CartItem.dish_id == dish.id)
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()

    if quantity == 0:
        if existing is not None:
            await db.delete(existing)
            await db.commit()
        rows = await get_cart_rows(db, user.id)
        return {"ok": True, "action": "removed", "cart": serialize_cart_rows(user, rows)}

    if quantity < 0:
        if existing is None:
            return {
                "ok": False,
                "error_code": "ITEM_NOT_IN_CART",
                "message": f"Dish '{dish.name}' ({dish.id}) is not currently in your cart.",
                "details": {"dish_id": dish.id},
            }
        new_qty = existing.quantity + quantity
        if new_qty <= 0:
            await db.delete(existing)
            action = "removed"
        else:
            existing.quantity = new_qty
            action = "decremented"
        await db.commit()
        rows = await get_cart_rows(db, user.id)
        return {"ok": True, "action": action, "cart": serialize_cart_rows(user, rows)}

    # --- ZERO-TRUST SERVER-SIDE GUARDRAILS (BEFORE ANY DB WRITE) ---
    closed_err = check_restaurant_open(rest)
    if closed_err is not None:
        return closed_err.to_dict()

    diet_err = check_diet_conflict(dish, user.diet)
    if diet_err is not None:
        return diet_err.to_dict()

    allergen_err = check_allergen_conflicts(dish, user.allergens)
    if allergen_err is not None:
        return allergen_err.to_dict()

    # Check single-restaurant cart rule
    current_rows = await get_cart_rows(db, user.id)
    if current_rows and current_rows[0].restaurant_id != rest.id:
        if not replace_cart:
            return {
                "ok": False,
                "error_code": "DIFFERENT_RESTAURANT_CONFLICT",
                "message": (
                    f"Your cart currently has items from '{current_rows[0].restaurant.name}' "
                    f"({current_rows[0].restaurant_id}). Ask the user before replacing with "
                    f"'{rest.name}' ({rest.id}), or pass replace_cart=True."
                ),
                "details": {
                    "current_restaurant_id": current_rows[0].restaurant_id,
                    "current_restaurant_name": current_rows[0].restaurant.name,
                    "target_restaurant_id": rest.id,
                    "target_restaurant_name": rest.name,
                },
            }
        await db.execute(delete(CartItem).where(CartItem.user_id == user.id))
        await db.flush()
        existing = None

    if existing is not None:
        existing.quantity = min(50, existing.quantity + quantity)
        if notes.strip():
            existing.notes = notes.strip()[:240]
        action = "updated"
    else:
        db.add(
            CartItem(
                user_id=user.id,
                restaurant_id=rest.id,
                dish_id=dish.id,
                quantity=min(50, quantity),
                notes=notes.strip()[:240],
            )
        )
        action = "added"

    await db.commit()
    rows = await get_cart_rows(db, user.id)
    return {
        "ok": True,
        "action": action,
        "dish": {"id": dish.id, "name": dish.name, "price": dish.price, "restaurant_id": rest.id},
        "cart": serialize_cart_rows(user, rows),
    }


async def set_cart_item_quantity_service(
    db: AsyncSession,
    user: User,
    *,
    dish_id: str,
    quantity: int,
    notes: str | None = None,
) -> dict[str, Any]:
    norm_dish_id = dish_id.strip().upper()
    existing = (
        await db.execute(
            select(CartItem)
            .options(selectinload(CartItem.dish), selectinload(CartItem.restaurant))
            .where(CartItem.user_id == user.id, CartItem.dish_id == norm_dish_id)
        )
    ).scalar_one_or_none()
    if existing is None:
        if quantity > 0:
            return await add_to_cart_service(db, user, dish_id=norm_dish_id, quantity=quantity, notes=notes or "")
        return {
            "ok": False,
            "error_code": "ITEM_NOT_IN_CART",
            "message": f"Dish '{norm_dish_id}' is not in your cart.",
            "details": {"dish_id": norm_dish_id},
        }

    if quantity == 0:
        await db.delete(existing)
        await db.commit()
        rows = await get_cart_rows(db, user.id)
        return {"ok": True, "action": "removed", "cart": serialize_cart_rows(user, rows)}

    closed_err = check_restaurant_open(existing.restaurant)
    if closed_err:
        return closed_err.to_dict()
    diet_err = check_diet_conflict(existing.dish, user.diet)
    if diet_err:
        return diet_err.to_dict()
    alg_err = check_allergen_conflicts(existing.dish, user.allergens)
    if alg_err:
        return alg_err.to_dict()

    existing.quantity = min(50, quantity)
    if notes is not None:
        existing.notes = notes.strip()[:240]
    await db.commit()
    rows = await get_cart_rows(db, user.id)
    return {"ok": True, "action": "updated", "cart": serialize_cart_rows(user, rows)}


async def clear_cart_service(db: AsyncSession, user: User) -> dict[str, Any]:
    await db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    await db.commit()
    return {"ok": True, "cart": serialize_cart_rows(user, [])}
