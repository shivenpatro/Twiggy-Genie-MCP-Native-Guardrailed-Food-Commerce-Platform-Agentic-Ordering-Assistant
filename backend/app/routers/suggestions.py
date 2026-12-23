"""Contextual time-of-day & weather suggestion router (Bonus 4)."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.models import User
from app.security import get_current_user
from app.services.suggestion_service import get_context_suggestions_service

router = APIRouter(prefix="/api/suggestions", tags=["suggestions"])


@router.get("/context")
async def get_suggestions(current_user: User = Depends(get_current_user)) -> dict:
    return {"ok": True, "context": await get_context_suggestions_service(current_user)}
