"use client";

import { useEffect, useState } from "react";
import { Flame, History, Wallet, UtensilsCrossed, RotateCcw } from "lucide-react";
import { listOrdersApi } from "@/lib/api";
import type { OrderData, PreferenceSummary } from "@/lib/types";
import { LiveOrderCard } from "./LiveOrderCard";

export function OrdersView({
  preferences,
  onReorder,
}: {
  preferences: PreferenceSummary | null;
  onReorder: (prompt: string) => void;
}) {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    listOrdersApi()
      .then((res) => setOrders(res.orders || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* G2 Preference Memory Hero */}
        <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-[#1A140C] via-[#121116] to-[#0E0E12] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-widest text-amber-400">
                Learned Taste Memory
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                {preferences?.quick_reorder_prompt || "Place your first order to unlock memory"}
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Genie automatically learns your favorite kitchens, spice comfort, and usual spend.
              </p>
            </div>
            {preferences?.frequent_dishes?.[0] && (
              <button
                onClick={() =>
                  onReorder(
                    `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-black transition hover:bg-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reorder Usual
              </button>
            )}
          </div>

          {preferences && preferences.total_orders > 0 && (
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                { label: "Orders", val: preferences.total_orders, icon: UtensilsCrossed, color: "text-[#FF5A1F]" },
                { label: "Avg Spend", val: `₹${preferences.avg_spend_inr}`, icon: Wallet, color: "text-emerald-400" },
                { label: "Typical Spice", val: `${preferences.typical_spice_level ?? "-"}/5`, icon: Flame, color: "text-rose-400" },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-2xl border border-white/[0.06] bg-black/35 p-3.5">
                    <Icon className={`h-4 w-4 ${stat.color}`} />
                    <p className="mt-2 font-mono text-xl font-bold text-white">{stat.val}</p>
                    <p className="text-[11px] text-zinc-400">{stat.label}</p>
                  </div>
                );
              })}
            </div>
          )}

          {preferences && preferences.frequent_dishes.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {preferences.frequent_dishes.slice(0, 4).map((d) => (
                <button
                  key={`${d.dish_id}-${d.restaurant_id}`}
                  onClick={() => onReorder(`Order 1 ${d.name} from ${d.restaurant_id}`)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-200 hover:border-amber-500/40 hover:bg-amber-500/12"
                >
                  <span className="font-semibold text-white">{d.name}</span>
                  <span className="text-zinc-400">{d.total_qty}x</span>
                  <span className="font-mono text-amber-300">₹{d.price_inr}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Orders List */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-[#FF5A1F]" />
            <h3 className="font-display text-base font-bold text-white">Active &amp; Past Orders</h3>
          </div>
          {loading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="h-48 rounded-2xl animate-shimmer" />
              <div className="h-48 rounded-2xl animate-shimmer" />
            </div>
          ) : orders.length === 0 ? (
            <div className="surface-card rounded-2xl p-10 text-center">
              <p className="text-sm font-medium text-zinc-300">No orders placed yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                Order through Genie AI or Explore Menu to see live SSE tracking here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {orders.map((o) => (
                <LiveOrderCard key={o.order_id} orderId={o.order_id} initialOrder={o} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
