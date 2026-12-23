"""Auth, profile management, and isolated eval user provisioning (M1)."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.constants import (
    CITY_COORDS,
    CITY_DEFAULT_ADDRESSES,
    normalize_allergens,
    normalize_city,
    normalize_diet,
)
from app.models import User
from app.schemas import EvalTokenRequest, LoginRequest, ProfileUpdateRequest, SignupRequest
from app.security import create_access_token, hash_password, verify_password


class AuthServiceError(Exception):
    def __init__(self, status_code: int, error_code: str, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.message = message


def _resolve_coords(city: str, latitude: float | None, longitude: float | None) -> tuple[float, float]:
    if latitude is not None and longitude is not None:
        return float(latitude), float(longitude)
    return CITY_COORDS[city]


async def signup_user(db: AsyncSession, payload: SignupRequest) -> tuple[User, str]:
    email = payload.email.lower().strip()
    existing = await db.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none() is not None:
        raise AuthServiceError(409, "EMAIL_EXISTS", f"An account with email '{email}' already exists.")

    try:
        city = normalize_city(payload.city)
        diet = normalize_diet(payload.diet)
    except ValueError as exc:
        raise AuthServiceError(400, "INVALID_PROFILE", str(exc)) from exc

    lat, lng = _resolve_coords(city, payload.latitude, payload.longitude)
    address = payload.address.strip() or CITY_DEFAULT_ADDRESSES[city]

    user = User(
        id=f"usr_{uuid.uuid4().hex[:16]}",
        email=email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        city=city,
        address=address,
        latitude=lat,
        longitude=lng,
        diet=diet,
        allergens=normalize_allergens(payload.allergens),
        default_budget=int(payload.default_budget),
        is_eval_user=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    token = create_access_token(user.id, user.email, is_eval=False)
    return user, token


async def login_user(db: AsyncSession, payload: LoginRequest) -> tuple[User, str]:
    email = payload.email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise AuthServiceError(401, "INVALID_CREDENTIALS", "Incorrect email or password.")
    token = create_access_token(user.id, user.email, is_eval=user.is_eval_user)
    return user, token


async def update_profile(db: AsyncSession, user: User, payload: ProfileUpdateRequest) -> User:
    try:
        if payload.city is not None:
            new_city = normalize_city(payload.city)
            city_changed = new_city != user.city
            user.city = new_city
            if city_changed and payload.latitude is None and payload.longitude is None:
                user.latitude, user.longitude = CITY_COORDS[new_city]
                if not payload.address:
                    user.address = CITY_DEFAULT_ADDRESSES[new_city]
        if payload.diet is not None:
            user.diet = normalize_diet(payload.diet)
    except ValueError as exc:
        raise AuthServiceError(400, "INVALID_PROFILE", str(exc)) from exc

    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.address is not None:
        user.address = payload.address.strip() or CITY_DEFAULT_ADDRESSES[user.city]
    if payload.latitude is not None and payload.longitude is not None:
        user.latitude = float(payload.latitude)
        user.longitude = float(payload.longitude)
    if payload.allergens is not None:
        user.allergens = normalize_allergens(payload.allergens)
    if payload.default_budget is not None:
        user.default_budget = int(payload.default_budget)

    await db.commit()
    await db.refresh(user)
    return user


async def provision_eval_user(db: AsyncSession, payload: EvalTokenRequest) -> tuple[User, str]:
    """Required contract for POST /api/eval/token: fresh isolated user + Bearer JWT."""
    try:
        city = normalize_city(payload.city)
        diet = normalize_diet(payload.diet)
    except ValueError as exc:
        raise AuthServiceError(400, "INVALID_EVAL_PROFILE", str(exc)) from exc

    lat, lng = CITY_COORDS[city]
    uid = f"eval_{uuid.uuid4().hex[:16]}"
    email = f"{uid}@eval.twiggy.local"
    # Random unusable password hash so eval accounts cannot be password-logged-in externally
    dummy_hash = hash_password(uuid.uuid4().hex + uuid.uuid4().hex)

    user = User(
        id=uid,
        email=email,
        name=f"Eval User ({diet}, {city})",
        password_hash=dummy_hash,
        city=city,
        address=CITY_DEFAULT_ADDRESSES[city],
        latitude=lat,
        longitude=lng,
        diet=diet,
        allergens=normalize_allergens(payload.allergens),
        default_budget=int(payload.budget),
        is_eval_user=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    token = create_access_token(user.id, user.email, is_eval=True)
    return user, token
