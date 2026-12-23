"""Shared pytest fixtures: isolated temp SQLite DB + real live uvicorn server for /mcp Streamable HTTP tests."""

from __future__ import annotations

import asyncio
import os
import socket
import sys
import tempfile
import threading
import time
from pathlib import Path

import httpx
import pytest
import pytest_asyncio
import uvicorn

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture(scope="session")
def live_server():
    """Boot the real FastAPI + /mcp Streamable HTTP app on an isolated temp SQLite DB."""
    tmp_dir = tempfile.TemporaryDirectory(prefix="twiggy_test_")
    db_path = Path(tmp_dir.name) / "test_twiggy.db"
    port = _free_port()
    base_url = f"http://127.0.0.1:{port}"
    mcp_url = f"{base_url}/mcp"

    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{db_path.as_posix()}"
    os.environ["PORT"] = str(port)
    os.environ["MCP_SELF_URL"] = mcp_url
    os.environ["ORDER_SIM_STEP_SECONDS"] = "0.25"
    os.environ["AGENT_MODE"] = "deterministic"
    os.environ["JWT_SECRET_KEY"] = "pytest-super-secret-jwt-key-1234567890"
    os.environ["SEED_DEMO_USER"] = "true"

    from app.config import get_settings

    get_settings.cache_clear()
    import app.database as db_mod
    import app.main as main_mod

    db_mod.init_db_globals(os.environ["DATABASE_URL"])

    config = uvicorn.Config(main_mod.app, host="127.0.0.1", port=port, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    # Wait until /health reports ok and 120/3000 seeded
    deadline = time.time() + 25.0
    ready = False
    while time.time() < deadline:
        try:
            r = httpx.get(f"{base_url}/health", timeout=1.0)
            if r.status_code == 200 and r.json().get("restaurants") == 120:
                ready = True
                break
        except Exception:
            pass
        time.sleep(0.15)

    assert ready, "Live test server failed to become ready in 25s"

    yield {
        "base_url": base_url,
        "mcp_url": mcp_url,
        "port": port,
        "db_path": db_path,
    }

    server.should_exit = True
    thread.join(timeout=5)
    tmp_dir.cleanup()


@pytest_asyncio.fixture
async def api(live_server):
    async with httpx.AsyncClient(base_url=live_server["base_url"], timeout=20.0) as client:
        yield client


def provision_token_sync(base_url: str, *, diet="veg", allergens=None, city="Bengaluru", budget=500) -> str:
    r = httpx.post(
        f"{base_url}/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
        timeout=10.0,
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert list(data.keys()) == ["token"]
    return data["token"]


async def provision_token(api: httpx.AsyncClient, *, diet="veg", allergens=None, city="Bengaluru", budget=500) -> str:
    r = await api.post(
        "/api/eval/token",
        json={"diet": diet, "allergens": allergens or [], "city": city, "budget": budget},
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert list(data.keys()) == ["token"], f"Expected exact {{'token': ...}} response, got {data}"
    return data["token"]
