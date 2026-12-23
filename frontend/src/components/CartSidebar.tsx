"use client";

import { useState } from "react";
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Users,
  CheckCircle2,
  X,
} from "lucide-react";
import { clearCartApi, patchCartItemApi, placeOrderApi, previewOrderApi } from "@/lib/api";
import type { CartState, OrderData, OrderPreview } from "@/lib/types";

interface CartSidebarProps {
  cart: CartState | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCartUpdated: (cart: CartState) => void;
  onOrderPlaced: (order: OrderData) => void;
  onOpenGroupOrder: () => void;
}

export function CartSidebar({
  cart,
  mobileOpen,
  onCloseMobile,
  onCartUpdated,
  onOrderPlaced,
  onOpenGroupOrder,
}: CartSidebarProps) {
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [hvConfirmed, setHvConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQty = async (dishId: string, newQty: number) => {
    setBusy(true);
    setError(null);
    setPreview(null);
    setHvConfirmed(false);
    try {
      const res = await patchCartItemApi(dishId, Math.max(0, newQty));
      onCartUpdated(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update cart");
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    setPreview(null);
    setHvConfirmed(false);
    try {
      const res = await clearCartApi();
      onCartUpdated(res.cart);
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setBusy(true);
    setError(null);
    setHvConfirmed(false);
    try {
      const prev = await previewOrderApi();
      setPreview(prev);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePlace = async () => {
    if (!preview) return;
    if (preview.requires_high_value_confirmation && !hvConfirmed) {
      setHvConfirmed(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await placeOrderApi(preview.confirmation_id, hvConfirmed);
      setPreview(null);
      setHvConfirmed(false);
      onOrderPlaced(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Order failed");
    } finally {
      setBusy(false);
    }
  };

  const inner = (
    <div className="flex h-full flex-col bg-[#0E1118]">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-orange-400" />
          <h2 className="text-sm font-bold text-white">Live Cart</h2>
          {cart && !cart.empty && (
            <span className="rounded-full bg-orange-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-orange-300">
              {cart.item_count}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {cart && !cart.empty && (
            <button
              onClick={handleClear}
              disabled={busy}
              title="Clear cart"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {!cart || cart.empty ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-zinc-500">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-zinc-300">Your cart is empty</p>
            <p className="mt-1 text-xs text-zinc-500">
              Ask Genie to search &amp; add safe dishes from 120 restaurants.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {cart.restaurant && (
              <div className="rounded-xl border border-white/10 bg-[#141926] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">{cart.restaurant.name}</p>
                    <p className="text-xs text-zinc-400">
                      {cart.restaurant.cuisine} · {cart.restaurant.city}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      cart.restaurant.is_open
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {cart.restaurant.is_open ? "Open" : "Closed"}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-400">
                  <Clock className="h-3 w-3 text-orange-400" />
                  <span>
                    {cart.prep_time_minutes}m prep + {cart.travel_time_minutes}m travel (
                    {cart.distance_km} km) ={" "}
                    <strong className="text-zinc-200">{cart.eta_minutes} min</strong>
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {cart.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="rounded-xl border border-white/10 bg-[#121620] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-zinc-400">
                        ₹{item.unit_price_inr} each
                      </p>
                      {item.notes && (
                        <p className="mt-0.5 text-[10px] text-orange-300">{item.notes}</p>
                      )}
                    </div>
                    <p className="font-mono text-xs font-bold text-white">
                      ₹{item.line_total_inr}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-mono text-[10px] text-zinc-500">{item.dish_id}</span>
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5">
                      <button
                        onClick={() => handleQty(item.dish_id, item.quantity - 1)}
                        disabled={busy}
                        className="rounded p-1 text-zinc-300 hover:bg-white/10"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-semibold text-white">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => handleQty(item.dish_id, item.quantity + 1)}
                        disabled={busy}
                        className="rounded p-1 text-zinc-300 hover:bg-white/10"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={onOpenGroupOrder}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/30 bg-orange-500/10 py-2 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/20"
            >
              <Users className="h-3.5 w-3.5" />
              Share Group Order Link
            </button>

            {cart.budget_exceeded && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  ₹{cart.budget_delta_inr} over your ₹{cart.default_budget_inr} default budget.
                </span>
              </div>
            )}

            {cart.requires_high_value_confirmation && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Above ₹{cart.high_value_threshold_inr} limit — server enforces explicit second
                  confirmation before placing.
                </span>
              </div>
            )}

            <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#121620] p-3 text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span className="font-mono text-zinc-200">₹{cart.subtotal_inr}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>GST (5%)</span>
                <span className="font-mono text-zinc-200">₹{cart.gst_inr}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Delivery fee</span>
                <span className="font-mono text-zinc-200">
                  {cart.delivery_fee_inr === 0 ? "FREE" : `₹${cart.delivery_fee_inr}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold text-white">
                <span>Total</span>
                <span className="font-mono text-orange-300">₹{cart.total_inr}</span>
              </div>
            </div>

            {preview && (
              <div className="space-y-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Preview Token Minted (5 min TTL)
                </div>
                <p className="break-all font-mono text-[10px] text-emerald-300/90">
                  {preview.confirmation_id}
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}
          </div>
        )}
      </div>

      {cart && !cart.empty && (
        <div className="space-y-2 border-t border-white/10 p-4">
          {!preview ? (
            <button
              onClick={handlePreview}
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-500/20 transition hover:brightness-110 disabled:opacity-50"
            >
              {busy ? "Validating..." : `Preview Order · ₹${cart.total_inr}`}
            </button>
          ) : (
            <button
              onClick={handlePlace}
              disabled={busy}
              className={`w-full rounded-xl py-2.5 text-sm font-bold text-white transition disabled:opacity-50 ${
                preview.requires_high_value_confirmation && !hvConfirmed
                  ? "bg-amber-500 hover:bg-amber-400"
                  : "bg-emerald-500 hover:bg-emerald-400"
              }`}
            >
              {busy
                ? "Placing..."
                : preview.requires_high_value_confirmation && !hvConfirmed
                  ? `Step 2: Confirm ₹${preview.total_inr} (>₹2,000)`
                  : `Confirm & Place Order · ₹${preview.total_inr}`}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden w-80 shrink-0 border-l border-white/10 lg:block xl:w-96">
        {inner}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/70 backdrop-blur-sm lg:hidden">
          <div className="h-full w-full max-w-sm border-l border-white/10">{inner}</div>
        </div>
      )}
    </>
  );
}
