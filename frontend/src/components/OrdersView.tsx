"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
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
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 animate-paper-settle">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="border-b border-[#16211A] pb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#B8472A]">
            Taste Memory &amp; Active Dispatches
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#16211A] sm:text-4xl">
            The Order <em className="italic text-[#1D4331]">Ledger</em>
          </h1>
        </div>

        {/* Preference Memory Sheet */}
        <section className="border border-[#16211A] bg-[#FFFDF9] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-[#D5CBB9] pb-4">
            <div>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#5A6258]">
                Learned Ordering Memory
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#16211A]">
                {preferences?.quick_reorder_prompt || "No past orders recorded yet."}
              </h2>
            </div>
            {preferences?.frequent_dishes?.[0] && (
              <button
                onClick={() =>
                  onReorder(
                    `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
                  )
                }
                className="inline-flex items-center gap-2 border border-[#16211A] bg-[#1D4331] px-4 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#F4EFE6] shadow-[2px_2px_0px_#16211A] transition hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reorder Usual
              </button>
            )}
          </div>

          {preferences && preferences.total_orders > 0 && (
            <>
              <div className="grid grid-cols-3 divide-x divide-[#D5CBB9] pt-4">
                <div className="pr-4">
                  <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">Orders</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#16211A]">
                    {preferences.total_orders}
                  </p>
                </div>
                <div className="px-4">
                  <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">Avg Spend</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#1D4331]">
                    ₹{preferences.avg_spend_inr}
                  </p>
                </div>
                <div className="pl-4">
                  <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">Spice Index</p>
                  <p className="mt-1 font-display text-3xl font-bold text-[#B8472A]">
                    {preferences.typical_spice_level ?? "—"}/5
                  </p>
                </div>
              </div>

              {preferences.frequent_dishes.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-dashed border-[#D5CBB9] pt-4">
                  {preferences.frequent_dishes.slice(0, 4).map((d) => (
                    <button
                      key={`${d.dish_id}-${d.restaurant_id}`}
                      onClick={() => onReorder(`Order 1 ${d.name} from ${d.restaurant_id}`)}
                      className="border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-1.5 font-mono text-[10.5px] text-[#16211A] transition hover:border-[#16211A]"
                    >
                      {d.name} · {d.total_qty}× · ₹{d.price_inr}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Orders */}
        <section>
          <h3 className="mb-3 border-b border-[#D5CBB9] pb-2 font-display text-xl font-bold text-[#16211A]">
            Dispatch History
          </h3>
          {loading ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="h-44 animate-shimmer border border-[#D5CBB9]" />
              <div className="h-44 animate-shimmer border border-[#D5CBB9]" />
            </div>
          ) : orders.length === 0 ? (
            <div className="border border-dashed border-[#C8BEAC] bg-[#FAF7F2] p-10 text-center">
              <p className="font-display text-lg italic text-[#5A6258]">
                The ledger is blank.
              </p>
              <p className="mt-1 font-mono text-[10.5px] text-[#8A8374]">
                Dispatched orders appear here with live SSE status updates.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {orders.map((o) => (
                <LiveOrderCard key={o.order_id} orderId={o.order_id} initialOrder={o} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
