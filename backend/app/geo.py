"""Geodesic distance (Haversine) and deterministic delivery ETA computation."""

from __future__ import annotations

import math

EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometers between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lng2 - lng1)

    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return round(EARTH_RADIUS_KM * c, 2)


def compute_travel_minutes(distance_km: float) -> int:
    """Deterministic urban delivery travel time calibrated to the 6-city dataset boxes.

    Formula: ceil(distance_km * 2.0) + 4 minutes (pickup/handoff buffer).
    At 3 km -> 10 min travel; at 8 km -> 20 min travel.
    """
    return math.ceil(max(0.0, distance_km) * 2.0) + 4


def calculate_eta(
    user_lat: float,
    user_lng: float,
    rest_lat: float,
    rest_lng: float,
    prep_minutes: int,
) -> dict[str, float | int]:
    """Return full ETA breakdown transparently."""
    distance_km = haversine_km(user_lat, user_lng, rest_lat, rest_lng)
    travel_time_minutes = compute_travel_minutes(distance_km)
    prep = max(0, int(prep_minutes))
    return {
        "distance_km": distance_km,
        "prep_time_minutes": prep,
        "travel_time_minutes": travel_time_minutes,
        "eta_minutes": prep + travel_time_minutes,
    }
