"""Time-of-day (IST) & Open-Meteo weather-aware smart craving suggestions (Bonus 4)."""

from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx

from app.constants import CITY_COORDS
from app.models import User

try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    IST = timezone(timedelta(hours=5, minutes=30), name="IST")
_WEATHER_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 900.0  # 15 minutes


def _ist_meal_band(hour: int) -> tuple[str, str]:
    if 5 <= hour < 11:
        return "Breakfast", "Morning pick-me-ups"
    if 11 <= hour < 16:
        return "Lunch", "Midday meal combos"
    if 16 <= hour < 19:
        return "Evening Snacks", "Chai-time cravings"
    if 19 <= hour < 23:
        return "Dinner", "Hearty dinner picks"
    return "Late Night", "Open-late comfort food"


def _wmo_condition(code: int, precipitation: float) -> tuple[str, str]:
    if precipitation > 0.2 or code in (51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99):
        return "Rainy", "rain"
    if code in (0, 1):
        return "Clear", "clear"
    if code in (2, 3, 45, 48):
        return "Cloudy", "cloudy"
    return "Pleasant", "pleasant"


def _fallback_weather(city: str, hour: int, month: int) -> dict[str, Any]:
    # Deterministic seasonal Indian city approximation if Open-Meteo is offline
    base_temp = {
        "Bengaluru": 25.0,
        "Mumbai": 29.0,
        "Delhi": 22.0 if month in (11, 12, 1, 2) else 34.0,
        "Hyderabad": 29.0,
        "Chennai": 31.0,
        "Pune": 26.0,
    }.get(city, 27.0)
    if hour < 9 or hour >= 22:
        base_temp -= 3.5
    elif 12 <= hour <= 16:
        base_temp += 3.0
    is_monsoon = month in (6, 7, 8, 9) and city in ("Mumbai", "Pune", "Bengaluru")
    return {
        "temp_c": round(base_temp, 1),
        "condition": "Rainy" if is_monsoon else "Clear",
        "kind": "rain" if is_monsoon else "clear",
        "precipitation_mm": 1.8 if is_monsoon else 0.0,
        "is_live": False,
    }


async def _fetch_weather(city: str, lat: float, lng: float, hour: int, month: int) -> dict[str, Any]:
    now_ts = time.monotonic()
    cached = _WEATHER_CACHE.get(city)
    if cached and (now_ts - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lng}&current=temperature_2m,precipitation,weather_code"
    )
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            cur = resp.json().get("current", {})
            temp = float(cur.get("temperature_2m", 27.0))
            precip = float(cur.get("precipitation", 0.0))
            code = int(cur.get("weather_code", 0))
            cond, kind = _wmo_condition(code, precip)
            data = {
                "temp_c": round(temp, 1),
                "condition": cond,
                "kind": kind,
                "precipitation_mm": round(precip, 2),
                "is_live": True,
            }
    except Exception:
        data = _fallback_weather(city, hour, month)

    _WEATHER_CACHE[city] = (now_ts, data)
    return data


async def get_context_suggestions_service(user: User) -> dict[str, Any]:
    now_ist = datetime.now(IST)
    band, tagline = _ist_meal_band(now_ist.hour)
    lat, lng = CITY_COORDS.get(user.city, (user.latitude, user.longitude))
    weather = await _fetch_weather(user.city, lat, lng, now_ist.hour, now_ist.month)

    temp = weather["temp_c"]
    kind = weather["kind"]
    diet_word = "jain " if user.diet == "jain" else ("veg " if user.diet == "veg" else "")
    alg_clause = f", no {user.allergens[0]}" if user.allergens else ""
    budget_cap = min(user.default_budget, 350)

    chips: list[dict[str, str]] = []
    if kind == "rain":
        chips.append(
            {
                "label": "Rainy Hot Biryani",
                "prompt": f"something hot and spicy {diet_word}biryani under ₹{budget_cap}{alg_clause}",
                "reason": f"Rainy {band.lower()} in {user.city} ({temp}°C)",
            }
        )
        chips.append(
            {
                "label": "Warm Street Chaat",
                "prompt": f"crispy {diet_word}street food snacks under ₹250{alg_clause}",
                "reason": "Perfect monsoon comfort bite",
            }
        )
    elif temp >= 31:
        chips.append(
            {
                "label": "Cool Light Lunch",
                "prompt": f"a light {diet_word}healthy meal under ₹{budget_cap}{alg_clause}",
                "reason": f"Warm {temp}°C weather in {user.city}",
            }
        )
        chips.append(
            {
                "label": "Sweet Dessert Treat",
                "prompt": f"a cool dessert under ₹200{alg_clause}",
                "reason": "Beat the heat",
            }
        )
    elif band == "Breakfast":
        chips.append(
            {
                "label": "South Indian Dosa",
                "prompt": f"fresh {diet_word}south indian dosa under ₹300 that arrives in 30 minutes{alg_clause}",
                "reason": "Classic morning fuel",
            }
        )
    elif band == "Evening Snacks":
        chips.append(
            {
                "label": "Evening Street Food",
                "prompt": f"spicy {diet_word}street food under ₹250{alg_clause}",
                "reason": "Chai-time snacking",
            }
        )
    elif band == "Late Night":
        chips.append(
            {
                "label": "Fast Late-Night Bite",
                "prompt": f"something quick {diet_word}under ₹{budget_cap} that arrives in 30 minutes{alg_clause}",
                "reason": "Open late right now",
            }
        )
    else:
        chips.append(
            {
                "label": f"Spicy {band} ≤30m",
                "prompt": f"order something spicy {diet_word}under ₹{budget_cap} that arrives in 30 minutes{alg_clause}",
                "reason": f"{tagline} in {user.city}",
            }
        )

    # Always include diverse high-signal chips up to 4
    extras = [
        {
            "label": "Top Rated Dinner",
            "prompt": f"top rated {diet_word}north indian dinner under ₹{user.default_budget}{alg_clause}",
            "reason": "Crowd favourites near you",
        },
        {
            "label": "Fast & Light",
            "prompt": f"a light {diet_word}meal under ₹300 that arrives in 30 minutes{alg_clause}",
            "reason": "Under 30 min ETA",
        },
        {
            "label": "Hinglish Quick Order",
            "prompt": f"kuch spicy {diet_word}₹300 ke andar, 30 min mein{', ' + user.allergens[0] + ' mat daalna' if user.allergens else ''}",
            "reason": "Try Hinglish mode",
        },
    ]
    existing_labels = {c["label"] for c in chips}
    for ex in extras:
        if len(chips) >= 4:
            break
        if ex["label"] not in existing_labels:
            chips.append(ex)

    return {
        "city": user.city,
        "ist_time": now_ist.strftime("%I:%M %p IST"),
        "meal_band": band,
        "tagline": tagline,
        "weather": weather,
        "chips": chips,
    }
