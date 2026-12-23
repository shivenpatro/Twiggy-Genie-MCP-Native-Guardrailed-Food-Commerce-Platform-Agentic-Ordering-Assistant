"""In-memory asyncio pub/sub hub broadcasting live order status updates to SSE clients."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from typing import Any


class OrderPubSubHub:
    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def subscribe(self, order_id: str) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        async with self._lock:
            self._subscribers[order_id].add(q)
        return q

    async def unsubscribe(self, order_id: str, queue: asyncio.Queue[dict[str, Any]]) -> None:
        async with self._lock:
            subs = self._subscribers.get(order_id)
            if subs and queue in subs:
                subs.remove(queue)
                if not subs:
                    self._subscribers.pop(order_id, None)

    async def publish(self, order_id: str, event: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._subscribers.get(order_id, ()))
        for q in targets:
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
                try:
                    q.put_nowait(event)
                except asyncio.QueueFull:
                    pass


order_hub = OrderPubSubHub()
