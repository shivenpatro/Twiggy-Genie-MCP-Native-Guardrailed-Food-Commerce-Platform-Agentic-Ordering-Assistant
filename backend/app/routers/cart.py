"""Cart API routes with server-side zero-trust guardrails (M2, M5)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.schemas import CartItemAddRequest, CartItemPatchRequest
from app.security import get_current_user
from app.services.cart_service import (
    add_to_cart_service,
    clear_cart_service,
    set_cart_item_quantity_service,
    view_cart_service,
)

router = APIRouter(prefix="/api/cart", tags=["cart"])


def _error_status(error_code: str) -> int:
    if error_code in ("DISH_NOT_FOUND", "ITEM_NOT_IN_CART"):
        return 404
    if error_code == "DIFFERENT_RESTAURANT_CONFLICT":
        return 409
    return 400


@router.get("")
async def get_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await view_cart_service(db, current_user)


@router.post("/items")
async def add_cart_item(
    payload: CartItemAddRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await add_to_cart_service(
        db,
        current_user,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
        notes=payload.notes,
        replace_cart=payload.replace_cart,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=_error_status(result.get("error_code", "")), detail=result)
    return result


@router.patch("/items/{dish_id}")
async def patch_cart_item(
    dish_id: str,
    payload: CartItemPatchRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await set_cart_item_quantity_service(
        db,
        current_user,
        dish_id=dish_id,
        quantity=payload.quantity,
        notes=payload.notes,
    )
    if not result.get("ok"):
        raise HTTPException(status_code=_error_status(result.get("error_code", "")), detail=result)
    return result


@router.delete("/items/{dish_id}")
async def delete_cart_item(
    dish_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    result = await set_cart_item_quantity_service(db, current_user, dish_id=dish_id, quantity=0)
    if not result.get("ok"):
        raise HTTPException(status_code=_error_status(result.get("error_code", "")), detail=result)
    return result


@router.delete("")
async def delete_cart(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await clear_cart_service(db, current_user)
