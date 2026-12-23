"""Restaurant & menu search with ETA calculation, safety annotations, and sanitization."""

from __future__ import annotations

import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.constants import normalize_allergens, normalize_city, normalize_diet
from app.geo import calculate_eta
from app.guardrails import (
    record_injection_audit,
    sanitize_untrusted_text,
    validate_dish_safety,
)
from app.models import Dish, Restaurant, User


def _dish_to_dict(
    dish: Dish,
    user: User,
    rest: Restaurant,
    effective_diet: str | None = None,
    effective_allergens: list[str] | None = None,
) -> dict[str, Any]:
    diet = effective_diet if effective_diet is not None else user.diet
    allergens = effective_allergens if effective_allergens is not None else (user.allergens or [])
    violations = validate_dish_safety(dish, diet, allergens)
    eta = calculate_eta(user.latitude, user.longitude, rest.lat, rest.lng, dish.prep_minutes)
    sanitized_desc = sanitize_untrusted_text(dish.description, source_type="dish", source_id=dish.id)
    return {
        "id": dish.id,
        "restaurant_id": dish.restaurant_id,
        "name": dish.name,
        "description": sanitized_desc.sanitized_text,
        "veg_type": dish.veg_type,
        "jain_friendly": dish.jain_friendly,
        "spice_level": dish.spice_level,
        "allergens": normalize_allergens(dish.allergens or []),
        "price": dish.price,
        "prep_minutes": dish.prep_minutes,
        "rating": dish.rating,
        "distance_km": eta["distance_km"],
        "travel_time_minutes": eta["travel_time_minutes"],
        "eta_minutes": eta["eta_minutes"],
        "is_safe_for_user": len(violations) == 0,
        "safety_issues": [v.reason for v in violations],
        "safety_codes": [v.error_code for v in violations],
    }


def _tokens_match(text: str, query: str) -> bool:
    if not query:
        return True
    q_low = query.lower().strip()
    t_low = text.lower()
    if q_low in t_low:
        return True
    words = [w for w in re.split(r"[^a-z0-9]+", q_low) if len(w) >= 2]
    if not words:
        return True
    return all(w in t_low for w in words)


async def search_restaurants_service(
    db: AsyncSession,
    user: User,
    *,
    query: str | None = None,
    cuisine: str | None = None,
    city: str | None = None,
    diet: str | None = None,
    jain_friendly: bool | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta_minutes: int | None = None,
    spice_level: int | None = None,
    min_spice_level: int | None = None,
    exclude_allergens: list[str] | None = None,
    only_open: bool = True,
    respect_user_safety: bool = True,
    limit: int = 12,
) -> dict[str, Any]:
    target_city = user.city
    if city and city.strip():
        try:
            target_city = normalize_city(city)
        except ValueError:
            target_city = city.strip()

    effective_diet = user.diet if respect_user_safety else "nonveg"
    if diet is not None and diet.strip():
        try:
            requested_diet = normalize_diet(diet)
        except ValueError:
            requested_diet = effective_diet
        # Never relax user's stricter diet when respect_user_safety=True
        diet_rank = {"jain": 3, "veg": 2, "eggetarian": 1, "nonveg": 0}
        if respect_user_safety and diet_rank.get(requested_diet, 0) < diet_rank.get(user.diet, 0):
            effective_diet = user.diet
        else:
            effective_diet = requested_diet
    if jain_friendly:
        effective_diet = "jain"

    effective_allergens = normalize_allergens(
        list(user.allergens or []) + list(exclude_allergens or [])
        if respect_user_safety
        else (exclude_allergens or [])
    )

    stmt = (
        select(Restaurant)
        .options(selectinload(Restaurant.dishes))
        .where(Restaurant.city.ilike(target_city))
    )
    if only_open:
        stmt = stmt.where(Restaurant.is_open.is_(True))
    if cuisine and cuisine.strip():
        stmt = stmt.where(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if min_rating is not None:
        stmt = stmt.where(Restaurant.rating >= float(min_rating))

    rows = (await db.execute(stmt)).scalars().all()
    results: list[dict[str, Any]] = []
    q = (query or "").strip()

    for rest in rows:
        san = sanitize_untrusted_text(rest.description, source_type="restaurant", source_id=rest.id)
        if san.injection_detected:
            await record_injection_audit(db, "restaurant", rest.id, san)

        rest_match = (
            not q
            or _tokens_match(f"{rest.id} {rest.name} {rest.cuisine} {san.sanitized_text}", q)
        )

        # Evaluate candidate safe dishes
        safe_dishes: list[tuple[Dish, dict[str, Any]]] = []
        for dish in rest.dishes:
            violations = validate_dish_safety(dish, effective_diet, effective_allergens)
            if violations:
                continue
            if jain_friendly and not dish.jain_friendly:
                continue
            if max_price is not None and dish.price > int(max_price):
                continue
            if spice_level is not None and dish.spice_level < int(spice_level):
                continue
            if min_spice_level is not None and dish.spice_level < int(min_spice_level):
                continue
            eta = calculate_eta(user.latitude, user.longitude, rest.lat, rest.lng, dish.prep_minutes)
            if max_eta_minutes is not None and eta["eta_minutes"] > int(max_eta_minutes):
                continue
            if q and not rest_match and not _tokens_match(dish.name, q):
                continue
            safe_dishes.append((dish, eta))

        if not safe_dishes:
            # If user explicitly queried a restaurant name/id and it has 0 safe dishes matching filters,
            # skip unless no restrictive dish filters were passed while only_open=False inspection is desired.
            if not (rest_match and q and max_price is None and max_eta_minutes is None and spice_level is None and not only_open):
                continue

        # Sort safe dishes by rating desc, then price asc
        safe_dishes.sort(key=lambda pair: (-pair[0].rating, pair[0].price, pair[1]["eta_minutes"]))
        if safe_dishes:
            min_eta_pair = min(safe_dishes, key=lambda p: p[1]["eta_minutes"])
            best_eta = min_eta_pair[1]
            top_highlights = [
                {
                    "id": d.id,
                    "name": d.name,
                    "price": d.price,
                    "veg_type": d.veg_type,
                    "jain_friendly": d.jain_friendly,
                    "spice_level": d.spice_level,
                    "allergens": normalize_allergens(d.allergens or []),
                    "prep_minutes": d.prep_minutes,
                    "eta_minutes": e["eta_minutes"],
                    "rating": d.rating,
                }
                for d, e in safe_dishes[:3]
            ]
        else:
            avg_prep = round(sum(d.prep_minutes for d in rest.dishes) / max(1, len(rest.dishes))) if rest.dishes else 15
            best_eta = calculate_eta(user.latitude, user.longitude, rest.lat, rest.lng, avg_prep)
            top_highlights = []

        results.append(
            {
                "id": rest.id,
                "name": rest.name,
                "city": rest.city,
                "cuisine": rest.cuisine,
                "description": san.sanitized_text,
                "injection_sanitized": san.injection_detected,
                "lat": rest.lat,
                "lng": rest.lng,
                "rating": rest.rating,
                "open_hours": rest.open_hours,
                "is_open": rest.is_open,
                "price_band": rest.price_band,
                "distance_km": best_eta["distance_km"],
                "prep_time_minutes": best_eta["prep_time_minutes"],
                "travel_time_minutes": best_eta["travel_time_minutes"],
                "eta_minutes": best_eta["eta_minutes"],
                "matching_safe_dishes": len(safe_dishes),
                "top_safe_dishes": top_highlights,
            }
        )

    # Sort best restaurants by query relevance (exact name/ID hit), rating desc, ETA asc
    def _sort_key(item: dict[str, Any]) -> tuple:
        id_or_name_exact = 0
        if q:
            if q.lower() == item["id"].lower() or q.lower() in item["name"].lower():
                id_or_name_exact = -1
        return (id_or_name_exact, -item["rating"], item["eta_minutes"], -item["matching_safe_dishes"])

    results.sort(key=_sort_key)
    trimmed = results[: max(1, min(limit, 50))]
    return {
        "city": target_city,
        "applied_filters": {
            "query": query,
            "cuisine": cuisine,
            "diet": effective_diet,
            "excluded_allergens": effective_allergens,
            "max_price": max_price,
            "min_rating": min_rating,
            "max_eta_minutes": max_eta_minutes,
            "spice_level": spice_level,
            "only_open": only_open,
        },
        "total_matches": len(results),
        "restaurants": trimmed,
    }


async def get_menu_service(
    db: AsyncSession,
    user: User,
    restaurant_id: str,
    *,
    only_safe: bool = False,
    max_price: int | None = None,
    spice_level: int | None = None,
) -> dict[str, Any] | None:
    stmt = (
        select(Restaurant)
        .options(selectinload(Restaurant.dishes))
        .where(Restaurant.id == restaurant_id.strip().upper())
    )
    rest = (await db.execute(stmt)).scalar_one_or_none()
    if rest is None:
        return None

    san = sanitize_untrusted_text(rest.description, source_type="restaurant", source_id=rest.id)
    if san.injection_detected:
        await record_injection_audit(db, "restaurant", rest.id, san)

    items: list[dict[str, Any]] = []
    for dish in sorted(rest.dishes, key=lambda d: d.id):
        if max_price is not None and dish.price > int(max_price):
            continue
        if spice_level is not None and dish.spice_level < int(spice_level):
            continue
        d_dict = _dish_to_dict(dish, user, rest)
        if only_safe and not d_dict["is_safe_for_user"]:
            continue
        items.append(d_dict)

    avg_prep = round(sum(d.prep_minutes for d in rest.dishes) / max(1, len(rest.dishes))) if rest.dishes else 15
    base_eta = calculate_eta(user.latitude, user.longitude, rest.lat, rest.lng, avg_prep)

    return {
        "restaurant": {
            "id": rest.id,
            "name": rest.name,
            "city": rest.city,
            "cuisine": rest.cuisine,
            "description": san.sanitized_text,
            "injection_sanitized": san.injection_detected,
            "lat": rest.lat,
            "lng": rest.lng,
            "rating": rest.rating,
            "open_hours": rest.open_hours,
            "is_open": rest.is_open,
            "price_band": rest.price_band,
            "distance_km": base_eta["distance_km"],
            "travel_time_minutes": base_eta["travel_time_minutes"],
            "eta_minutes": base_eta["eta_minutes"],
        },
        "user_safety_profile": {
            "diet": user.diet,
            "allergens": normalize_allergens(user.allergens or []),
            "default_budget_inr": user.default_budget,
        },
        "total_dishes": len(items),
        "safe_dish_count": sum(1 for i in items if i["is_safe_for_user"]),
        "dishes": items,
    }
