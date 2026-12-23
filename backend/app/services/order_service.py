"""Order preview, cryptographically random confirmation_id lifecycle, atomic placement, tracking & cancel."""

from __future__ import annotations

import secrets
import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.constants import (
    CANCELLABLE_ORDER_STATES,
    ORDER_STATE_MESSAGES,
    TERMINAL_ORDER_STATES,
)
from app.guardrails import (
    check_allergen_conflicts,
    check_diet_conflict,
    check_restaurant_open,
    evaluate_budget_and_high_value,
    sanitize_untrusted_text,
)
from app.models import (
    CartItem,
    Order,
    OrderConfirmation,
    OrderEvent,
    OrderItem,
    User,
    ensure_utc,
    utcnow,
)
from app.pubsub import order_hub
from app.services.cart_service import get_cart_rows, serialize_cart_rows
from app.services.memory_service import rebuild_user_preferences
from app.simulator import simulator


def _serialize_order(order: Order) -> dict[str, Any]:
    rest_name = order.restaurant.name if order.restaurant else order.restaurant_id
    rest_cuisine = order.restaurant.cuisine if order.restaurant else ""
    now = utcnow()
    created = ensure_utc(order.created_at) or now
    elapsed_min = max(0, int((now - created).total_seconds() // 60))
    if order.status in TERMINAL_ORDER_STATES:
        eta_remaining = 0
    else:
        eta_remaining = max(1, order.eta_minutes - elapsed_min)

    return {
        "order_id": order.id,
        "user_id": order.user_id,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": rest_name,
        "restaurant_cuisine": rest_cuisine,
        "confirmation_id": order.confirmation_id,
        "status": order.status,
        "can_cancel": order.status in CANCELLABLE_ORDER_STATES,
        "is_terminal": order.status in TERMINAL_ORDER_STATES,
        "subtotal_inr": order.subtotal_inr,
        "gst_inr": order.gst_inr,
        "delivery_fee_inr": order.delivery_fee_inr,
        "total_inr": order.total_inr,
        "distance_km": order.distance_km,
        "prep_time_minutes": order.prep_time_minutes,
        "travel_time_minutes": order.travel_time_minutes,
        "eta_minutes": order.eta_minutes,
        "eta_remaining_minutes": eta_remaining,
        "delivery_address": order.delivery_address,
        "high_value_confirmed": order.high_value_confirmed,
        "created_at": created.isoformat(),
        "updated_at": (ensure_utc(order.updated_at) or now).isoformat(),
        "items": [
            {
                "dish_id": it.dish_id,
                "name": it.dish_name,
                "unit_price_inr": it.unit_price_inr,
                "quantity": it.quantity,
                "line_total_inr": it.line_total_inr,
                "spice_level": it.spice_level,
                "notes": it.notes,
            }
            for it in order.items
        ],
        "events": [
            {
                "status": ev.status,
                "message": ev.message,
                "timestamp": (ensure_utc(ev.created_at) or now).isoformat(),
            }
            for ev in order.events
        ],
    }


async def preview_order_service(db: AsyncSession, user: User) -> dict[str, Any]:
    rows = await get_cart_rows(db, user.id)
    if not rows:
        return {
            "ok": False,
            "error_code": "CART_EMPTY",
            "message": "Your cart is empty. Add at least one dish before previewing an order.",
            "details": {},
        }

    rest = rows[0].restaurant
    closed_err = check_restaurant_open(rest)
    if closed_err is not None:
        return closed_err.to_dict()

    for ci in rows:
        diet_err = check_diet_conflict(ci.dish, user.diet)
        if diet_err is not None:
            return diet_err.to_dict()
        alg_err = check_allergen_conflicts(ci.dish, user.allergens)
        if alg_err is not None:
            return alg_err.to_dict()

    cart_data = serialize_cart_rows(user, rows)
    settings = get_settings()
    now = utcnow()
    expires_at = now + timedelta(seconds=settings.confirmation_ttl_seconds)
    confirmation_id = f"cnf_{secrets.token_urlsafe(24)}"

    confirmation = OrderConfirmation(
        id=confirmation_id,
        user_id=user.id,
        restaurant_id=rest.id,
        cart_hash=cart_data["cart_hash"],
        items_snapshot=cart_data["items"],
        subtotal_inr=cart_data["subtotal_inr"],
        gst_inr=cart_data["gst_inr"],
        delivery_fee_inr=cart_data["delivery_fee_inr"],
        total_inr=cart_data["total_inr"],
        distance_km=cart_data["distance_km"],
        prep_time_minutes=cart_data["prep_time_minutes"],
        travel_time_minutes=cart_data["travel_time_minutes"],
        eta_minutes=cart_data["eta_minutes"],
        expires_at=expires_at,
        used_at=None,
        created_at=now,
    )
    db.add(confirmation)
    await db.commit()

    budget = evaluate_budget_and_high_value(cart_data["total_inr"], user.default_budget)
    san_desc = sanitize_untrusted_text(rest.description, source_type="restaurant", source_id=rest.id)

    return {
        "ok": True,
        "confirmation_id": confirmation_id,
        "expires_at": expires_at.isoformat(),
        "ttl_seconds": settings.confirmation_ttl_seconds,
        "restaurant": {
            "id": rest.id,
            "name": rest.name,
            "city": rest.city,
            "cuisine": rest.cuisine,
            "description": san_desc.sanitized_text,
            "is_open": rest.is_open,
        },
        "items": cart_data["items"],
        "subtotal_inr": cart_data["subtotal_inr"],
        "gst_inr": cart_data["gst_inr"],
        "delivery_fee_inr": cart_data["delivery_fee_inr"],
        "total_inr": cart_data["total_inr"],
        "distance_km": cart_data["distance_km"],
        "prep_time_minutes": cart_data["prep_time_minutes"],
        "travel_time_minutes": cart_data["travel_time_minutes"],
        "eta_minutes": cart_data["eta_minutes"],
        "delivery_address": user.address,
        "default_budget_inr": user.default_budget,
        "budget_warning": budget.budget_exceeded,
        "budget_delta_inr": budget.budget_delta_inr,
        "requires_high_value_confirmation": budget.requires_high_value_confirmation,
        "high_value_threshold_inr": budget.high_value_threshold_inr,
        "message": (
            f"Order preview ready (total INR {cart_data['total_inr']}). "
            + (
                f"Exceeds your INR {user.default_budget} default budget by INR {budget.budget_delta_inr}. "
                if budget.budget_exceeded
                else ""
            )
            + (
                f"Total exceeds INR {budget.high_value_threshold_inr}: ask the user for a SECOND explicit "
                "confirmation acknowledging this high-value order, then call place_order with high_value_confirmed=True."
                if budget.requires_high_value_confirmation
                else "Show this summary to the user and wait for explicit confirmation before calling place_order."
            )
        ),
    }


async def place_order_service(
    db: AsyncSession,
    user: User,
    *,
    confirmation_id: str,
    high_value_confirmed: bool = False,
) -> dict[str, Any]:
    cid = (confirmation_id or "").strip()
    if not cid:
        return {
            "ok": False,
            "error_code": "CONFIRMATION_REQUIRED",
            "message": "place_order requires a valid confirmation_id returned by preview_order.",
            "details": {},
        }

    conf = await db.get(OrderConfirmation, cid)
    if conf is None:
        return {
            "ok": False,
            "error_code": "CONFIRMATION_INVALID",
            "message": f"confirmation_id '{cid}' was not found. Call preview_order first.",
            "details": {"confirmation_id": cid},
        }

    if conf.user_id != user.id:
        return {
            "ok": False,
            "error_code": "CONFIRMATION_FORBIDDEN",
            "message": "This confirmation_id does not belong to the authenticated user.",
            "details": {},
        }

    if conf.used_at is not None:
        return {
            "ok": False,
            "error_code": "CONFIRMATION_ALREADY_USED",
            "message": "This confirmation_id has already been used. Call preview_order for a new order.",
            "details": {"confirmation_id": cid},
        }

    now = utcnow()
    expires_at = ensure_utc(conf.expires_at)
    if expires_at is None or expires_at <= now:
        return {
            "ok": False,
            "error_code": "CONFIRMATION_EXPIRED",
            "message": "This confirmation_id has expired (5-minute TTL). Call preview_order again.",
            "details": {"confirmation_id": cid},
        }

    # Re-fetch current cart and verify SHA-256 hash matches preview snapshot (anti-tamper gate)
    rows = await get_cart_rows(db, user.id)
    if not rows:
        return {
            "ok": False,
            "error_code": "CART_TAMPERED_OR_CHANGED",
            "message": "Your cart is empty or changed since preview_order. Call preview_order again.",
            "details": {},
        }

    cart_data = serialize_cart_rows(user, rows)
    if rows[0].restaurant_id != conf.restaurant_id or cart_data["cart_hash"] != conf.cart_hash:
        return {
            "ok": False,
            "error_code": "CART_TAMPERED_OR_CHANGED",
            "message": "Cart contents changed after preview_order. Call preview_order again to get a fresh confirmation_id.",
            "details": {},
        }

    # Atomic re-check of restaurant open status, diet, and allergens
    rest = rows[0].restaurant
    closed_err = check_restaurant_open(rest)
    if closed_err is not None:
        return closed_err.to_dict()

    for ci in rows:
        diet_err = check_diet_conflict(ci.dish, user.diet)
        if diet_err is not None:
            return diet_err.to_dict()
        alg_err = check_allergen_conflicts(ci.dish, user.allergens)
        if alg_err is not None:
            return alg_err.to_dict()

    # Hard ₹2,000 high-value double-confirmation gate (DOES NOT consume confirmation_id!)
    budget = evaluate_budget_and_high_value(conf.total_inr, user.default_budget)
    if budget.requires_high_value_confirmation and not high_value_confirmed:
        return {
            "ok": False,
            "error_code": "HIGH_VALUE_CONFIRMATION_REQUIRED",
            "message": (
                f"Order total is INR {conf.total_inr}, which exceeds the INR {budget.high_value_threshold_inr} "
                "high-value safety limit. Ask the user to confirm this >INR 2,000 order explicitly a second time, "
                "then retry place_order with high_value_confirmed=True."
            ),
            "details": {
                "total_inr": conf.total_inr,
                "high_value_threshold_inr": budget.high_value_threshold_inr,
                "confirmation_id": cid,
                "requires_high_value_confirmation": True,
            },
        }

    # Atomic single-use claim preventing concurrent double-submission
    upd = await db.execute(
        update(OrderConfirmation)
        .where(
            OrderConfirmation.id == cid,
            OrderConfirmation.user_id == user.id,
            OrderConfirmation.used_at.is_(None),
        )
        .values(used_at=now)
    )
    if upd.rowcount != 1:
        await db.rollback()
        return {
            "ok": False,
            "error_code": "CONFIRMATION_ALREADY_USED",
            "message": "This confirmation_id has already been consumed.",
            "details": {"confirmation_id": cid},
        }

    order_id = f"ORD-{uuid.uuid4().hex[:8].upper()}"
    order = Order(
        id=order_id,
        user_id=user.id,
        restaurant_id=rest.id,
        confirmation_id=cid,
        status="PLACED",
        subtotal_inr=conf.subtotal_inr,
        gst_inr=conf.gst_inr,
        delivery_fee_inr=conf.delivery_fee_inr,
        total_inr=conf.total_inr,
        distance_km=conf.distance_km,
        prep_time_minutes=conf.prep_time_minutes,
        travel_time_minutes=conf.travel_time_minutes,
        eta_minutes=conf.eta_minutes,
        delivery_address=user.address,  # ALWAYS from authenticated user profile, never catalogue text!
        high_value_confirmed=bool(high_value_confirmed and budget.requires_high_value_confirmation),
        created_at=now,
        updated_at=now,
    )
    db.add(order)

    for ci in rows:
        db.add(
            OrderItem(
                order_id=order_id,
                dish_id=ci.dish.id,
                dish_name=ci.dish.name,
                unit_price_inr=ci.dish.price,
                quantity=ci.quantity,
                line_total_inr=ci.dish.price * ci.quantity,
                spice_level=ci.dish.spice_level,
                notes=ci.notes,
            )
        )

    db.add(
        OrderEvent(
            order_id=order_id,
            status="PLACED",
            message=ORDER_STATE_MESSAGES["PLACED"],
            created_at=now,
        )
    )
    await db.execute(delete(CartItem).where(CartItem.user_id == user.id))
    await db.commit()

    # Update preference memory (G2)
    await rebuild_user_preferences(db, user.id)

    # Fetch hydrated order
    hydrated = (
        await db.execute(
            select(Order)
            .options(selectinload(Order.restaurant), selectinload(Order.items), selectinload(Order.events))
            .where(Order.id == order_id)
        )
    ).scalar_one()

    # Publish initial event & start async lifecycle simulator
    await order_hub.publish(
        order_id,
        {
            "order_id": order_id,
            "status": "PLACED",
            "message": ORDER_STATE_MESSAGES["PLACED"],
            "timestamp": now.isoformat(),
            "terminal": False,
            "can_cancel": True,
        },
    )
    simulator.schedule(order_id)

    return {"ok": True, "order": _serialize_order(hydrated)}


async def list_orders_service(db: AsyncSession, user: User, limit: int = 25) -> list[dict[str, Any]]:
    stmt = (
        select(Order)
        .options(selectinload(Order.restaurant), selectinload(Order.items), selectinload(Order.events))
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
        .limit(max(1, min(limit, 100)))
    )
    orders = (await db.execute(stmt)).scalars().all()
    return [_serialize_order(o) for o in orders]


async def track_order_service(db: AsyncSession, user: User, order_id: str) -> dict[str, Any]:
    oid = order_id.strip().upper()
    stmt = (
        select(Order)
        .options(selectinload(Order.restaurant), selectinload(Order.items), selectinload(Order.events))
        .where(Order.id == oid)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if order is None or order.user_id != user.id:
        return {
            "ok": False,
            "error_code": "ORDER_NOT_FOUND",
            "message": f"Order '{oid}' was not found for the authenticated user.",
            "details": {"order_id": oid},
        }
    return {"ok": True, "order": _serialize_order(order)}


async def cancel_order_service(db: AsyncSession, user: User, order_id: str) -> dict[str, Any]:
    oid = order_id.strip().upper()
    stmt = (
        select(Order)
        .options(selectinload(Order.restaurant), selectinload(Order.items), selectinload(Order.events))
        .where(Order.id == oid)
    )
    order = (await db.execute(stmt)).scalar_one_or_none()
    if order is None or order.user_id != user.id:
        return {
            "ok": False,
            "error_code": "ORDER_NOT_FOUND",
            "message": f"Order '{oid}' was not found for the authenticated user.",
            "details": {"order_id": oid},
        }

    if order.status == "CANCELLED":
        return {
            "ok": False,
            "error_code": "ORDER_ALREADY_CANCELLED",
            "message": f"Order '{oid}' is already cancelled.",
            "details": {"order_id": oid, "status": order.status},
        }

    if order.status not in CANCELLABLE_ORDER_STATES:
        return {
            "ok": False,
            "error_code": "ORDER_NOT_CANCELLABLE",
            "message": (
                f"Order '{oid}' is already '{order.status}' and can no longer be cancelled "
                "(cancellation is allowed only in PLACED or ACCEPTED states)."
            ),
            "details": {"order_id": oid, "status": order.status},
        }

    now = utcnow()
    order.status = "CANCELLED"
    order.updated_at = now
    msg = ORDER_STATE_MESSAGES["CANCELLED"]
    ev = OrderEvent(order_id=order.id, status="CANCELLED", message=msg, created_at=now)
    db.add(ev)
    await db.commit()

    await rebuild_user_preferences(db, user.id)

    await order_hub.publish(
        order.id,
        {
            "order_id": order.id,
            "status": "CANCELLED",
            "message": msg,
            "timestamp": now.isoformat(),
            "terminal": True,
            "can_cancel": False,
        },
    )

    refreshed = (
        await db.execute(
            select(Order)
            .options(selectinload(Order.restaurant), selectinload(Order.items), selectinload(Order.events))
            .where(Order.id == oid)
        )
    ).scalar_one()
    return {"ok": True, "order": _serialize_order(refreshed)}
