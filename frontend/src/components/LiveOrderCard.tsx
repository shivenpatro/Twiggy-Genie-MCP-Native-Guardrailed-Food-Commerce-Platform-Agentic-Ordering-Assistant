"use client";

import { useEffect, useState } from "react";
import { cancelOrderApi, streamOrderApi } from "@/lib/api";
import type { OrderData, OrderEventItem } from "@/lib/types";

const STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Kitchen" },
  { key: "OUT_FOR_DELIVERY", label: "En route" },
  { key: "DELIVERED", label: "Arrived" },
] as const;

/** Heritage dispatch timetable order tracker subscribed to SSE updates. */
export function LiveOrderCard({
  orderId,
  initialOrder,
}: {
  orderId: string;
  initialOrder?: OrderData | null;
}) {
  const [order, setOrder] = useState<OrderData | null>(initialOrder || null);
  const [events, setEvents] = useState<OrderEventItem[]>(initialOrder?.events || []);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLiveConnected(true);
    streamOrderApi(
      orderId,
      (evName, data) => {
        if (evName === "snapshot") {
          const snap = data as unknown as OrderData;
          setOrder(snap);
          setEvents(snap.events || []);
        } else if (evName === "status") {
          const st = data as {
            status: OrderData["status"];
            message: string;
            timestamp: string;
            terminal: boolean;
            can_cancel: boolean;
          };
          setOrder((prev) =>
            prev
              ? {
                  ...prev,
                  status: st.status,
                  is_terminal: st.terminal,
                  can_cancel: st.can_cancel,
                  eta_remaining_minutes: st.terminal ? 0 : prev.eta_remaining_minutes,
                }
              : prev
          );
          setEvents((prev) => {
            if (prev.some((e) => e.status === st.status)) return prev;
            return [...prev, { status: st.status, message: st.message, timestamp: st.timestamp }];
          });
          if (st.terminal) setLiveConnected(false);
        }
      },
      controller.signal
    ).catch(() => setLiveConnected(false));

    return () => {
      controller.abort();
      setLiveConnected(false);
    };
  }, [orderId]);

  const handleCancel = async () => {
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await cancelOrderApi(orderId);
      setOrder(res.order);
      setEvents(res.order.events || []);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "Could not cancel");
    } finally {
      setCancelling(false);
    }
  };

  if (!order) {
    return (
      <div className="mt-3 border border-[#D5CBB9] bg-[#FFFDF9] p-4 font-mono text-[11px] text-[#5A6258]">
        Dialing live stream for {orderId}...
      </div>
    );
  }

  const isCancelled = order.status === "CANCELLED";
  const currentIdx = STEPS.findIndex((s) => s.key === order.status);
  const progressPct = isCancelled ? 0 : Math.max(0, (currentIdx / (STEPS.length - 1)) * 100);

  return (
    <div className="mt-4 border border-[#16211A] bg-[#FFFDF9] p-4 shadow-[4px_4px_0px_#16211A]">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-dashed border-[#16211A]/25 pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px]">
            <span className="font-semibold text-[#16211A]">{order.order_id}</span>
            <span
              className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest ${
                isCancelled
                  ? "bg-[#B8472A] text-[#FFFDF9]"
                  : order.status === "DELIVERED"
                    ? "bg-[#1D4331] text-[#F4EFE6]"
                    : "bg-[#9F7014] text-[#FFFDF9]"
              }`}
            >
              {liveConnected && !order.is_terminal ? "LIVE · " : ""}
              {order.status.replaceAll("_", " ")}
            </span>
          </div>
          <p className="mt-1 font-display text-lg font-bold text-[#16211A]">
            {order.restaurant_name}
          </p>
        </div>

        <div className="text-right font-mono">
          <p className="text-sm font-bold text-[#16211A]">₹{order.total_inr}</p>
          <p className="text-[10px] uppercase tracking-wider text-[#5A6258]">
            {isCancelled
              ? "VOID"
              : order.status === "DELIVERED"
                ? "COMPLETE"
                : `ETA ${order.eta_remaining_minutes}M`}
          </p>
        </div>
      </div>

      {isCancelled ? (
        <div className="my-3 border border-[#B8472A] bg-[#F6E7E2] px-3 py-2 font-mono text-[10.5px] uppercase tracking-wider text-[#B8472A]">
          Order voided at customer request.
        </div>
      ) : (
        <div className="relative my-5">
          <div className="absolute left-[8%] right-[8%] top-[7px] h-[2px] bg-[#E6DDD0]">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-[#1D4331] transition-all duration-700"
            />
          </div>
          <div className="relative grid grid-cols-5">
            {STEPS.map((st, idx) => {
              const done = currentIdx >= idx;
              const active = currentIdx === idx;
              return (
                <div key={st.key} className="flex flex-col items-center text-center">
                  <span
                    className={`h-4 w-4 border transition-all duration-500 ${
                      active
                        ? "border-[#16211A] bg-[#B8472A] scale-110"
                        : done
                          ? "border-[#1D4331] bg-[#1D4331]"
                          : "border-[#C8BEAC] bg-[#FFFDF9]"
                    }`}
                  />
                  <span
                    className={`mt-2 font-mono text-[9.5px] uppercase tracking-wider ${
                      active
                        ? "font-semibold text-[#B8472A]"
                        : done
                          ? "font-semibold text-[#16211A]"
                          : "text-[#8A8374]"
                    }`}
                  >
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-1 border-t border-dashed border-[#16211A]/25 pt-2.5 font-mono text-[10px]">
        {events.slice(-4).map((ev, i) => (
          <div key={`${ev.status}-${i}`} className="flex items-start justify-between gap-2">
            <span className="text-[#5A6258]">
              <strong className="text-[#16211A]">{ev.status}</strong> — {ev.message}
            </span>
            <span className="shrink-0 text-[#8A8374]">
              {new Date(ev.timestamp).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
          </div>
        ))}
      </div>

      {cancelError && (
        <p className="mt-2 font-mono text-[10px] text-[#B8472A]">{cancelError}</p>
      )}

      {order.can_cancel && (
        <div className="mt-3 flex justify-end">
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="border border-[#B8472A] bg-transparent px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#B8472A] transition hover:bg-[#B8472A] hover:text-[#FFFDF9] disabled:opacity-50"
          >
            {cancelling ? "Voiding..." : "Cancel Order"}
          </button>
        </div>
      )}
    </div>
  );
}
