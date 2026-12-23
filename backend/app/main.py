"""FastAPI entrypoint mounting REST/SSE APIs AND the Remote MCP Streamable HTTP server at /mcp."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import create_tables, dispose_engine, get_session_factory, init_db_globals
from app.mcp_server.server import mcp_asgi_app, mcp_server
from app.routers import auth, cart, chat, group_orders, health, orders, preferences, restaurants, suggestions
from app.simulator import simulator
from scripts.seed import seed_catalog, seed_demo_user

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("twiggy.main")


class MCPSlashNormalizeMiddleware:
    """Rewrite exact `/mcp` to `/mcp/` internally so POST clients never suffer 307 redirects."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] == "http" and scope.get("path") == "/mcp":
            scope = dict(scope)
            scope["path"] = "/mcp/"
            if "raw_path" in scope:
                scope["raw_path"] = b"/mcp/"
        await self.app(scope, receive, send)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    init_db_globals()
    await create_tables()

    factory = get_session_factory()
    async with factory() as session:
        stats = await seed_catalog(session, force=False)
        await seed_demo_user(session)
    logger.info("Catalog ready: %s (db=%s)", stats, "postgres" if settings.resolved_database_url.startswith("postgresql") else "sqlite")

    await simulator.resume_active_orders()

    async with mcp_server.session_manager.run():
        logger.info("Twiggy Remote MCP Server live at /mcp (Streamable HTTP stateless)")
        yield

    await simulator.shutdown()
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Twiggy Genie API & MCP Server",
        description="MCP-Native Guardrailed Food Commerce Platform & Agentic Ordering Assistant",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$|^https://.*\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Mcp-Session-Id", "X-Request-Id"],
    )
    app.add_middleware(MCPSlashNormalizeMiddleware)

    # REST & SSE APIs
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(restaurants.router)
    app.include_router(cart.router)
    app.include_router(orders.router)
    app.include_router(chat.router)
    app.include_router(preferences.router)
    app.include_router(group_orders.router)
    app.include_router(suggestions.router)

    # Mount Remote MCP Server (Streamable HTTP + Bearer JWT middleware) at /mcp
    app.mount("/mcp", mcp_asgi_app)
    return app


app = create_app()
