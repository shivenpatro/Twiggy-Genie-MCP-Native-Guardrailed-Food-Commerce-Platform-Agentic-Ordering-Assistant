"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ChefHat,
  Bike,
  XCircle,
  PackageCheck,
  Radio,
} from "lucide-react";
import { cancelOrderApi, streamOrderApi } from "@/lib/api";
import type { OrderData, OrderEventItem } from "@/lib/types";

const STEPS = [
  { key: "PLACED", label: "Placed", icon: PackageCheck },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PREPARING", label: "Preparing", icon: ChefHat },
  { key: "OUT_FOR_DELIVERY", label: "On the way", icon: Bike },
  { key: "DELIVERED", label: "Delivered", icon: CheckCircle2 },
] as const;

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
      <div className="mt-3 rounded-2xl border border-white/10 bg-[#121620] p-4 text-xs text-zinc-400">
        Connecting to live tracker for <span className="font-mono text-zinc-200">{orderId}</span>...
      </div>
    );
  }

  const isCancelled = order.status === "CANCELLED";
  const currentIdx = STEPS.findIndex((s) => s.key === order.status);

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-orange-500/30 bg-gradient-to-br from-[#161B26] to-[#10141D] p-4 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-orange-300">{order.order_id}</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                isCancelled
                  ? "bg-rose-500/20 text-rose-300"
                  : order.status === "DELIVERED"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-orange-500/20 text-orange-200"
              }`}
            >
              {liveConnected && !order.is_terminal && (
                <Radio className="h-2.5 w-2.5 animate-pulse" />
              )}
              {order.status.replaceAll("_", " ")}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-white">{order.restaurant_name}</p>
        </div>

        <div className="text-right">
          <p className="font-mono text-sm font-bold text-white">₹{order.total_inr}</p>
          <p className="flex items-center justify-end gap-1 text-[11px] text-zinc-400">
            <Clock className="h-3 w-3 text-orange-400" />
            {isCancelled
              ? "Cancelled"
              : order.status === "DELIVERED"
                ? "Delivered"
                : `~${order.eta_remaining_minutes} min`}
          </p>
        </div>
      </div>

      {/* Stepper */}
      {isCancelled ? (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <XCircle className="h-4 w-4 shrink-0" />
          Order was cancelled.
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-5 gap-1">
          {STEPS.map((st, idx) => {
            const Icon = st.icon;
            const done = currentIdx >= idx;
            const active = currentIdx === idx;
            return (
              <div key={st.key} className="flex flex-col items-center text-center">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all ${
                    done
                      ? active
                        ? "border-orange-400 bg-orange-500 text-white shadow-lg shadow-orange-500/40"
                        : "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                      : "border-white/10 bg-white/5 text-zinc-500"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span
                  className={`mt-1 text-[10px] font-medium ${
                    done ? "text-zinc-100" : "text-zinc-500"
                  }`}
                >
                  {st.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Timeline */}
      <div className="space-y-1 border-t border-white/5 pt-2.5">
        {events.slice(-4).map((ev, i) => (
          <div key={`${ev.status}-${i}`} className="flex items-start justify-between gap-2 text-[11px]">
            <span className="text-zinc-300">
              <span className="font-mono font-semibold text-orange-300">{ev.status}</span> —{" "}
              {ev.message}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-zinc-500">
              {new Date(ev.timestamp).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </span>
          </div>
        ))}
      </div>

      {cancelError && <p className="mt-2 text-xs text-rose-300">{cancelError}</p>}

      {order.can_cancel && (
        <div className="mt-3 flex justify-end">
          <button
            onClick={handleCancel}
            disabled={cancelling}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            {cancelling ? "Cancelling..." : "Cancel Order"}
          </button>
        </div>
      )}
    </div>
  );
}
