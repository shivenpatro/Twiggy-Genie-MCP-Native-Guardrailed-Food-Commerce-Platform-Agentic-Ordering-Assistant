"""Async background order-status lifecycle simulator.

Transitions active orders through:
  PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
Halts cleanly on CANCELLED and resumes any in-flight orders on backend startup.
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import select

from app.config import get_settings
from app.constants import ORDER_STATE_MESSAGES, ORDER_STATES, TERMINAL_ORDER_STATES
from app.database import get_session_factory
from app.models import Order, OrderEvent, ensure_utc, utcnow
from app.pubsub import order_hub

logger = logging.getLogger("twiggy.simulator")


class OrderLifecycleSimulator:
    def __init__(self) -> None:
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._stopping = False

    def schedule(self, order_id: str) -> None:
        if self._stopping:
            return
        existing = self._tasks.get(order_id)
        if existing and not existing.done():
            return
        task = asyncio.create_task(self._run_order(order_id), name=f"order-sim-{order_id}")
        self._tasks[order_id] = task
        task.add_done_callback(lambda _t, oid=order_id: self._tasks.pop(oid, None))

    async def resume_active_orders(self) -> int:
        self._stopping = False
        factory = get_session_factory()
        async with factory() as session:
            rows = await session.execute(
                select(Order.id).where(Order.status.notin_(list(TERMINAL_ORDER_STATES)))
            )
            order_ids = list(rows.scalars().all())
        for oid in order_ids:
            self.schedule(oid)
        if order_ids:
            logger.info("Resumed lifecycle simulation for %d active orders", len(order_ids))
        return len(order_ids)

    async def shutdown(self) -> None:
        self._stopping = True
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self._tasks.clear()

    async def _run_order(self, order_id: str) -> None:
        step_seconds = max(0.05, float(get_settings().order_sim_step_seconds))
        factory = get_session_factory()

        try:
            while not self._stopping:
                await asyncio.sleep(step_seconds)
                async with factory() as session:
                    order = await session.get(Order, order_id)
                    if order is None or order.status in TERMINAL_ORDER_STATES:
                        return
                    try:
                        idx = ORDER_STATES.index(order.status)
                    except ValueError:
                        return
                    if idx >= len(ORDER_STATES) - 1:
                        return
                    next_state = ORDER_STATES[idx + 1]
                    now = utcnow()
                    order.status = next_state
                    order.updated_at = now
                    msg = ORDER_STATE_MESSAGES[next_state]
                    ev = OrderEvent(order_id=order.id, status=next_state, message=msg, created_at=now)
                    session.add(ev)
                    await session.commit()
                    await session.refresh(ev)

                await order_hub.publish(
                    order_id,
                    {
                        "order_id": order_id,
                        "status": next_state,
                        "message": msg,
                        "timestamp": (ensure_utc(ev.created_at) or now).isoformat(),
                        "terminal": next_state in TERMINAL_ORDER_STATES,
                        "can_cancel": next_state in ("PLACED", "ACCEPTED"),
                    },
                )
                if next_state in TERMINAL_ORDER_STATES:
                    return
        except asyncio.CancelledError:
            return
        except Exception:
            logger.exception("Simulator error for order %s", order_id)


simulator = OrderLifecycleSimulator()
