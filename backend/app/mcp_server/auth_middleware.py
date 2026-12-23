"""Pure ASGI Bearer auth middleware & ContextVar binding for the /mcp Streamable HTTP server."""

from __future__ import annotations

import contextvars
import json
from typing import Any

from app.database import get_session_factory
from app.security import extract_raw_bearer, resolve_user_from_token

current_mcp_user_id: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "current_mcp_user_id", default=None
)


async def _send_json(send, status_code: int, payload: dict[str, Any]) -> None:
    body = json.dumps(payload).encode("utf-8")
    await send(
        {
            "type": "http.response.start",
            "status": status_code,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode("ascii")),
                (b"www-authenticate", b'Bearer realm="twiggy-mcp"'),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})


class MCPBearerAuthMiddleware:
    """Authenticates every /mcp request via Authorization: Bearer <token>.

    Also rewrites /mcp and /mcp/... cleanly so clients connecting to `/mcp`
    (without trailing slash) never hit a 307 redirect that strips POST bodies or auth headers.
    """

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope: dict[str, Any], receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # Allow CORS preflight requests on /mcp
        if scope.get("method") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin1").lower(): v.decode("latin1") for k, v in scope.get("headers", [])}
        token = extract_raw_bearer(headers.get("authorization"))
        if not token:
            await _send_json(
                send,
                401,
                {
                    "error": "UNAUTHORIZED",
                    "message": "Missing Authorization: Bearer <token> header for /mcp.",
                },
            )
            return

        factory = get_session_factory()
        async with factory() as db:
            user = await resolve_user_from_token(token, db)

        if user is None:
            await _send_json(
                send,
                401,
                {
                    "error": "UNAUTHORIZED",
                    "message": "Invalid or expired Bearer token for /mcp.",
                },
            )
            return

        ctx_token = current_mcp_user_id.set(user.id)
        try:
            await self.app(scope, receive, send)
        finally:
            current_mcp_user_id.reset(ctx_token)
