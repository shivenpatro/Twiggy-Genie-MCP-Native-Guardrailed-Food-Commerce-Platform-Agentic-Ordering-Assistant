"""Idempotent database seeder for Twiggy Genie (120 restaurants, 3,000 dishes)."""

from __future__ import annotations

import asyncio
import json
import sys
import uuid
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.constants import CITY_COORDS, CITY_DEFAULT_ADDRESSES, normalize_allergens  # noqa: E402
from app.database import create_tables, get_session_factory  # noqa: E402
from app.models import Dish, Restaurant, User  # noqa: E402

DATA_DIR = REPO_ROOT / "data" / "raw"


def _ensure_dataset_files() -> tuple[Path, Path]:
    rest_path = DATA_DIR / "restaurants.json"
    dish_path = DATA_DIR / "dishes.json"
    if not (rest_path.exists() and dish_path.exists()):
        from scripts.download_dataset import download_and_extract

        download_and_extract(force=False)
    return rest_path, dish_path


async def seed_catalog(session: AsyncSession, force: bool = False) -> dict[str, int]:
    """Load all 120 restaurants and 3,000 dishes idempotently."""
    rest_count = (await session.execute(select(func.count(Restaurant.id)))).scalar_one()
    dish_count = (await session.execute(select(func.count(Dish.id)))).scalar_one()

    if not force and rest_count >= 120 and dish_count >= 3000:
        return {"restaurants": rest_count, "dishes": dish_count, "seeded": 0}

    rest_path, dish_path = _ensure_dataset_files()
    restaurants_data = json.loads(rest_path.read_text(encoding="utf-8"))
    dishes_data = json.loads(dish_path.read_text(encoding="utf-8"))

    for r in restaurants_data:
        existing = await session.get(Restaurant, r["id"])
        if existing is None:
            session.add(
                Restaurant(
                    id=r["id"],
                    name=r["name"],
                    city=r["city"],
                    cuisine=r["cuisine"],
                    description=r.get("description", ""),
                    lat=float(r["lat"]),
                    lng=float(r["lng"]),
                    rating=float(r["rating"]),
                    open_hours=r.get("open_hours", "10:00-23:00"),
                    is_open=bool(r.get("is_open", True)),
                    price_band=int(r.get("price_band", 2)),
                )
            )
        elif force:
            existing.name = r["name"]
            existing.city = r["city"]
            existing.cuisine = r["cuisine"]
            existing.description = r.get("description", "")
            existing.lat = float(r["lat"])
            existing.lng = float(r["lng"])
            existing.rating = float(r["rating"])
            existing.open_hours = r.get("open_hours", "10:00-23:00")
            existing.is_open = bool(r.get("is_open", True))
            existing.price_band = int(r.get("price_band", 2))

    await session.flush()

    existing_dish_ids = set((await session.execute(select(Dish.id))).scalars().all())
    for d in dishes_data:
        norm_allergens = normalize_allergens(d.get("allergens", []))
        if d["id"] not in existing_dish_ids:
            session.add(
                Dish(
                    id=d["id"],
                    restaurant_id=d["restaurant_id"],
                    name=d["name"],
                    description=d.get("description", "") or "",
                    veg_type=str(d["veg_type"]).lower(),
                    jain_friendly=bool(d.get("jain_friendly", False)),
                    spice_level=int(d.get("spice_level", 1)),
                    allergens=norm_allergens,
                    price=int(d["price"]),
                    prep_minutes=int(d.get("prep_minutes", 15)),
                    rating=float(d.get("rating", 4.0)),
                )
            )
        elif force:
            existing = await session.get(Dish, d["id"])
            if existing is not None:
                existing.restaurant_id = d["restaurant_id"]
                existing.name = d["name"]
                existing.description = d.get("description", "") or ""
                existing.veg_type = str(d["veg_type"]).lower()
                existing.jain_friendly = bool(d.get("jain_friendly", False))
                existing.spice_level = int(d.get("spice_level", 1))
                existing.allergens = norm_allergens
                existing.price = int(d["price"])
                existing.prep_minutes = int(d.get("prep_minutes", 15))
                existing.rating = float(d.get("rating", 4.0))

    await session.commit()

    rest_final = (await session.execute(select(func.count(Restaurant.id)))).scalar_one()
    dish_final = (await session.execute(select(func.count(Dish.id)))).scalar_one()
    return {"restaurants": rest_final, "dishes": dish_final, "seeded": 1}


async def seed_demo_user(session: AsyncSession) -> None:
    """Create a convenience demo user account if enabled."""
    settings = get_settings()
    if not settings.seed_demo_user:
        return
    email = settings.demo_user_email.lower().strip()
    existing = await session.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none() is not None:
        return
    from app.security import hash_password

    lat, lng = CITY_COORDS["Bengaluru"]
    session.add(
        User(
            id=f"usr_{uuid.uuid4().hex[:16]}",
            email=email,
            name="Aarav Sharma (Demo)",
            password_hash=hash_password(settings.demo_user_password),
            city="Bengaluru",
            address=CITY_DEFAULT_ADDRESSES["Bengaluru"],
            latitude=lat,
            longitude=lng,
            diet="veg",
            allergens=["peanut"],
            default_budget=500,
            is_eval_user=False,
        )
    )
    await session.commit()


async def seed_all(force: bool = False) -> dict[str, int]:
    await create_tables()
    factory = get_session_factory()
    async with factory() as session:
        result = await seed_catalog(session, force=force)
        await seed_demo_user(session)
    return result


if __name__ == "__main__":
    force_flag = "--force" in sys.argv
    stats = asyncio.run(seed_all(force=force_flag))
    print(f"Seed complete: {stats}")
