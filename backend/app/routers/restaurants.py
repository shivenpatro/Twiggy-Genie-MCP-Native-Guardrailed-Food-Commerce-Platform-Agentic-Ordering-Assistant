"""Restaurant search and menu API routes (M2)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.security import get_current_user
from app.services.catalog_service import get_menu_service, search_restaurants_service

router = APIRouter(prefix="/api/restaurants", tags=["restaurants"])


@router.get("")
async def list_restaurants(
    query: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    city: str | None = Query(default=None),
    diet: str | None = Query(default=None),
    veg: bool | None = Query(default=None),
    jain_friendly: bool | None = Query(default=None),
    max_price: int | None = Query(default=None, ge=1),
    min_rating: float | None = Query(default=None, ge=0.0, le=5.0),
    max_eta_minutes: int | None = Query(default=None, ge=1),
    spice_level: int | None = Query(default=None, ge=0, le=5),
    exclude_allergens: str | None = Query(default=None, description="Comma-separated allergens"),
    only_open: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    effective_diet = diet
    if veg is True and not effective_diet:
        effective_diet = "veg"
    extra_allergens = [a.strip() for a in (exclude_allergens or "").split(",") if a.strip()]
    return await search_restaurants_service(
        db,
        current_user,
        query=query,
        cuisine=cuisine,
        city=city,
        diet=effective_diet,
        jain_friendly=jain_friendly,
        max_price=max_price,
        min_rating=min_rating,
        max_eta_minutes=max_eta_minutes,
        spice_level=spice_level,
        exclude_allergens=extra_allergens,
        only_open=only_open,
        limit=limit,
    )


@router.get("/{restaurant_id}/menu")
async def get_restaurant_menu(
    restaurant_id: str,
    only_safe: bool = Query(default=False),
    max_price: int | None = Query(default=None, ge=1),
    spice_level: int | None = Query(default=None, ge=0, le=5),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await get_menu_service(
        db,
        current_user,
        restaurant_id,
        only_safe=only_safe,
        max_price=max_price,
        spice_level=spice_level,
    )
    if result is None:
        raise HTTPException(
            status_code=404,
            detail={"error_code": "RESTAURANT_NOT_FOUND", "message": f"Restaurant '{restaurant_id}' not found."},
        )
    return result
