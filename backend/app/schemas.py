"""Pydantic v2 API request and response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & Profile ---
class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    city: str = Field(default="Bengaluru")
    address: str = Field(default="")
    latitude: float | None = None
    longitude: float | None = None
    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    default_budget: int = Field(default=500, ge=50, le=50000)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1)


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    city: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    diet: str | None = None
    allergens: list[str] | None = None
    default_budget: int | None = Field(default=None, ge=50, le=50000)


class EvalTokenRequest(BaseModel):
    """Exact required automated test contract for POST /api/eval/token."""

    diet: str = Field(default="veg")
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru")
    budget: int = Field(default=500, ge=1)


class EvalTokenResponse(BaseModel):
    token: str


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    name: str
    city: str
    address: str
    latitude: float
    longitude: float
    diet: str
    allergens: list[str]
    default_budget: int
    is_eval_user: bool = False
    created_at: datetime


class AuthResponse(BaseModel):
    token: str
    user: UserProfileResponse


# --- Cart & Orders ---
class CartItemAddRequest(BaseModel):
    dish_id: str = Field(min_length=1, max_length=32)
    quantity: int = Field(default=1, ge=-50, le=50)
    notes: str = Field(default="", max_length=240)
    replace_cart: bool = Field(default=False)


class CartItemPatchRequest(BaseModel):
    quantity: int = Field(ge=0, le=50)
    notes: str | None = Field(default=None, max_length=240)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str = Field(min_length=4, max_length=128)
    high_value_confirmed: bool = Field(default=False)


# --- Chat ---
class ChatStreamRequest(BaseModel):
    thread_id: str | None = None
    message: str = Field(min_length=1, max_length=4000)
    language_hint: str | None = Field(default=None, description="Optional hint: en | hinglish | hi")


# --- Group Orders (Bonus 3) ---
class GroupOrderCreateRequest(BaseModel):
    restaurant_id: str | None = None


class GroupOrderItemCreateRequest(BaseModel):
    participant_name: str = Field(min_length=1, max_length=80)
    participant_diet: str = Field(default="nonveg")
    participant_allergens: list[str] = Field(default_factory=list)
    dish_id: str = Field(min_length=1, max_length=32)
    quantity: int = Field(default=1, ge=1, le=20)
    notes: str = Field(default="", max_length=200)


class ServiceResult(BaseModel):
    ok: bool = True
    data: dict[str, Any] = Field(default_factory=dict)
