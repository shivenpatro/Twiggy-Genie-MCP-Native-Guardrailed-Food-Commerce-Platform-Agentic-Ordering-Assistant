"use client";

import { useEffect, useState } from "react";
import { X, History, Flame, Wallet, UtensilsCrossed } from "lucide-react";
import { listOrdersApi } from "@/lib/api";
import type { OrderData, PreferenceSummary } from "@/lib/types";
import { LiveOrderCard } from "./LiveOrderCard";

interface OrdersDrawerProps {
  open: boolean;
  preferences: PreferenceSummary | null;
  onClose: () => void;
  onReorder: (prompt: string) => void;
}

export function OrdersDrawer({ open, preferences, onClose, onReorder }: OrdersDrawerProps) {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    listOrdersApi()
      .then((res) => setOrders(res.orders || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-white/10 bg-[#0E1118]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-orange-400" />
            <h2 className="text-base font-bold text-white">Orders & Preference Memory</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* G2 Preference Memory */}
          <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 to-transparent p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Learned Ordering Memory
            </h3>
            {!preferences || preferences.total_orders === 0 ? (
              <p className="mt-2 text-xs text-zinc-400">
                Place your first order and Genie will remember your favorite restaurants, spice
                level, and average spend.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-black/30 p-2.5 text-center">
                    <UtensilsCrossed className="mx-auto mb-1 h-3.5 w-3.5 text-orange-400" />
                    <p className="font-mono text-sm font-bold text-white">
                      {preferences.total_orders}
                    </p>
                    <p className="text-[10px] text-zinc-400">Orders</p>
                  </div>
                  <div className="rounded-xl bg-black/30 p-2.5 text-center">
                    <Wallet className="mx-auto mb-1 h-3.5 w-3.5 text-emerald-400" />
                    <p className="font-mono text-sm font-bold text-white">
                      ₹{preferences.avg_spend_inr}
                    </p>
                    <p className="text-[10px] text-zinc-400">Avg Spend</p>
                  </div>
                  <div className="rounded-xl bg-black/30 p-2.5 text-center">
                    <Flame className="mx-auto mb-1 h-3.5 w-3.5 text-rose-400" />
                    <p className="font-mono text-sm font-bold text-white">
                      {preferences.typical_spice_level ?? "-"}/5
                    </p>
                    <p className="text-[10px] text-zinc-400">Avg Spice</p>
                  </div>
                </div>

                {preferences.frequent_dishes.length > 0 && (
                  <div className="space-y-1.5">
                    {preferences.frequent_dishes.slice(0, 3).map((d) => (
                      <div
                        key={`${d.dish_id}-${d.restaurant_id}`}
                        className="flex items-center justify-between rounded-xl border border-white/5 bg-black/25 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-white">{d.name}</p>
                          <p className="text-[10px] text-zinc-400">
                            {d.restaurant_name} · ordered {d.total_qty}x
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            onReorder(`Order 1 ${d.name} from ${d.restaurant_id}`);
                            onClose();
                          }}
                          className="rounded-lg bg-orange-500/20 px-2.5 py-1 text-[11px] font-semibold text-orange-300 hover:bg-orange-500/30"
                        >
                          Reorder
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Orders list */}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
              Recent Orders
            </h3>
            {loading ? (
              <p className="text-xs text-zinc-500">Loading orders...</p>
            ) : orders.length === 0 ? (
              <p className="text-xs text-zinc-500">No orders yet.</p>
            ) : (
              <div className="space-y-3">
                {orders.map((o) => (
                  <LiveOrderCard key={o.order_id} orderId={o.order_id} initialOrder={o} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
