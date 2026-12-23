"""Health & readiness endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models import Dish, InjectionAuditLog, Restaurant

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)) -> dict:
    settings = get_settings()
    rest_count = (await db.execute(select(func.count(Restaurant.id)))).scalar_one()
    dish_count = (await db.execute(select(func.count(Dish.id)))).scalar_one()
    inj_count = (await db.execute(select(func.count(InjectionAuditLog.id)))).scalar_one()
    providers = settings.configured_llm_providers()
    db_kind = "postgresql" if settings.resolved_database_url.startswith("postgresql") else "sqlite"

    effective_mode = (
        "deterministic_mcp"
        if settings.agent_mode == "deterministic" or (settings.agent_mode == "auto" and not providers)
        else f"llm:{providers[0]}"
    )

    return {
        "status": "ok",
        "service": "twiggy-genie-mcp",
        "database": db_kind,
        "restaurants": rest_count,
        "dishes": dish_count,
        "mcp_ready": True,
        "mcp_endpoint": "/mcp",
        "agent_mode": effective_mode,
        "configured_providers": providers,
        "injections_neutralized_logged": inj_count,
    }
