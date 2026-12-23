"""Group order shared-link endpoints (Bonus 3)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import User
from app.schemas import GroupOrderCreateRequest, GroupOrderItemCreateRequest
from app.security import get_current_user
from app.services.group_service import (
    add_group_order_item_service,
    create_group_order_service,
    get_group_order_public_service,
    merge_group_order_service,
    remove_group_order_item_service,
)

router = APIRouter(prefix="/api/group-orders", tags=["group-orders"])


@router.post("")
async def create_group_order(
    payload: GroupOrderCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await create_group_order_service(db, current_user, payload.restaurant_id)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res)
    return res


@router.get("/{share_code}")
async def get_group_order(
    share_code: str,
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await get_group_order_public_service(db, share_code)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res)
    return res


@router.post("/{share_code}/items")
async def add_group_order_item(
    share_code: str,
    payload: GroupOrderItemCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await add_group_order_item_service(
        db,
        share_code,
        participant_name=payload.participant_name,
        participant_diet=payload.participant_diet,
        participant_allergens=payload.participant_allergens,
        dish_id=payload.dish_id,
        quantity=payload.quantity,
        notes=payload.notes,
    )
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res)
    return res


@router.delete("/{share_code}/items/{item_id}")
async def delete_group_order_item(
    share_code: str,
    item_id: int,
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await remove_group_order_item_service(db, share_code, item_id)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res)
    return res


@router.post("/{share_code}/merge")
async def merge_group_order(
    share_code: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    res = await merge_group_order_service(db, current_user, share_code)
    if not res.get("ok"):
        code = res.get("error_code", "")
        raise HTTPException(status_code=404 if code == "GROUP_ORDER_NOT_FOUND" else 400, detail=res)
    return res
