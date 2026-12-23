"""Official MCP Streamable HTTP client used by Genie to dogfood /mcp with the user's Bearer JWT."""

from __future__ import annotations

import json
from typing import Any

from mcp.client.session import ClientSession
from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client


def _decode_call_result(result: Any) -> dict[str, Any]:
    """Extract JSON payload cleanly from MCP 2.x CallToolResult."""
    structured = getattr(result, "structured_content", None)
    if isinstance(structured, dict) and structured:
        return structured

    content = getattr(result, "content", None) or []
    for item in content:
        txt = getattr(item, "text", None)
        if txt:
            try:
                parsed = json.loads(txt)
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                return {"ok": not bool(getattr(result, "is_error", False)), "message": txt}

    return {"ok": not bool(getattr(result, "is_error", False))}


class TwiggyMCPClient:
    """Real Streamable HTTP MCP client communicating over /mcp with Authorization: Bearer <token>."""

    def __init__(self, mcp_url: str, bearer_token: str) -> None:
        self.mcp_url = mcp_url
        self.bearer_token = bearer_token

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        http_client = create_mcp_http_client(
            headers={"Authorization": f"Bearer {self.bearer_token}"},
        )
        async with http_client:
            async with streamable_http_client(self.mcp_url, http_client=http_client) as (read_stream, write_stream):
                async with ClientSession(read_stream, write_stream) as session:
                    await session.initialize()
                    result = await session.call_tool(name, arguments or {})
                    payload = _decode_call_result(result)
                    if getattr(result, "is_error", False) and payload.get("ok", True):
                        payload["ok"] = False
                    return payload

    async def list_tools(self) -> list[dict[str, Any]]:
        http_client = create_mcp_http_client(
            headers={"Authorization": f"Bearer {self.bearer_token}"},
        )
        async with http_client:
            async with streamable_http_client(self.mcp_url, http_client=http_client) as (read_stream, write_stream):
                async with ClientSession(read_stream, write_stream) as session:
                    await session.initialize()
                    res = await session.list_tools()
                    return [
                        {
                            "name": t.name,
                            "description": t.description or "",
                            "input_schema": getattr(t, "input_schema", None) or getattr(t, "inputSchema", {}),
                        }
                        for t in res.tools
                    ]
