"""Strict Pydantic v2 input and output schemas for all 8 required MCP tools (M3)."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class RestaurantHighlightDish(BaseModel):
    id: str
    name: str
    price: int
    veg_type: str
    jain_friendly: bool
    spice_level: int = Field(ge=0, le=5)
    allergens: list[str]
    prep_minutes: int
    eta_minutes: int
    rating: float


class RestaurantSummaryOutput(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    injection_sanitized: bool = False
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    distance_km: float
    prep_time_minutes: int
    travel_time_minutes: int
    eta_minutes: int
    matching_safe_dishes: int
    top_safe_dishes: list[RestaurantHighlightDish] = Field(default_factory=list)


class SearchRestaurantsOutput(BaseModel):
    ok: bool = True
    city: str
    applied_filters: dict[str, Any]
    total_matches: int
    restaurants: list[RestaurantSummaryOutput]


class MenuDishOutput(BaseModel):
    id: str
    restaurant_id: str
    name: str
    description: str = ""
    veg_type: str
    jain_friendly: bool
    spice_level: int = Field(ge=0, le=5)
    allergens: list[str]
    price: int
    prep_minutes: int
    rating: float
    distance_km: float
    travel_time_minutes: int
    eta_minutes: int
    is_safe_for_user: bool
    safety_issues: list[str] = Field(default_factory=list)
    safety_codes: list[str] = Field(default_factory=list)


class GetMenuOutput(BaseModel):
    ok: bool = True
    error_code: str | None = None
    message: str | None = None
    restaurant: dict[str, Any] | None = None
    user_safety_profile: dict[str, Any] | None = None
    total_dishes: int = 0
    safe_dish_count: int = 0
    dishes: list[MenuDishOutput] = Field(default_factory=list)


class CartStateOutput(BaseModel):
    ok: bool = True
    action: str | None = None
    error_code: str | None = None
    message: str | None = None
    details: dict[str, Any] | None = None
    dish: dict[str, Any] | None = None
    cart: dict[str, Any] | None = None


class PreviewOrderOutput(BaseModel):
    ok: bool = True
    error_code: str | None = None
    message: str | None = None
    details: dict[str, Any] | None = None
    confirmation_id: str | None = None
    expires_at: str | None = None
    ttl_seconds: int | None = None
    restaurant: dict[str, Any] | None = None
    items: list[dict[str, Any]] = Field(default_factory=list)
    subtotal_inr: int = 0
    gst_inr: int = 0
    delivery_fee_inr: int = 0
    total_inr: int = 0
    distance_km: float = 0.0
    prep_time_minutes: int = 0
    travel_time_minutes: int = 0
    eta_minutes: int = 0
    delivery_address: str = ""
    default_budget_inr: int = 0
    budget_warning: bool = False
    budget_delta_inr: int = 0
    requires_high_value_confirmation: bool = False
    high_value_threshold_inr: int = 2000


class OrderActionOutput(BaseModel):
    ok: bool = True
    error_code: str | None = None
    message: str | None = None
    details: dict[str, Any] | None = None
    order: dict[str, Any] | None = None
