"use client";

import { useEffect, useState } from "react";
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
  Timer,
} from "lucide-react";
import { clearCartApi, patchCartItemApi, placeOrderApi, previewOrderApi } from "@/lib/api";
import { getCuisineImage } from "@/lib/cuisine";
import type { CartState, OrderData, OrderPreview } from "@/lib/types";
import { DietMark } from "./DietMark";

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
  const [ttlLeft, setTtlLeft] = useState<number>(0);
  const [hvConfirmed, setHvConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live countdown timer for minted confirmation_id
  useEffect(() => {
    if (!preview?.expires_at) {
      setTtlLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000));
      setTtlLeft(rem);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [preview?.expires_at]);

  // Reset preview whenever cart contents hash changes
  useEffect(() => {
    setPreview(null);
    setHvConfirmed(false);
  }, [cart?.cart_hash]);

  const handleQty = async (dishId: string, newQty: number) => {
    setBusy(true);
    setError(null);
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

  const budgetPct =
    cart && cart.default_budget_inr > 0
      ? Math.min(100, Math.round((cart.total_inr / cart.default_budget_inr) * 100))
      : 0;
  const prepPct =
    cart && cart.eta_minutes > 0
      ? Math.round((cart.prep_time_minutes / cart.eta_minutes) * 100)
      : 50;
  const fmtTtl = `${Math.floor(ttlLeft / 60)}:${String(ttlLeft % 60).padStart(2, "0")}`;

  const inner = (
    <div className="flex h-full flex-col bg-[#0B0B0F]">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-[#FF5A1F]" />
          <h2 className="font-display text-sm font-bold text-white">Live Cart</h2>
          {cart && !cart.empty && (
            <span className="rounded-full bg-[#FF5A1F]/20 px-2 py-0.5 font-mono text-[10px] font-bold text-orange-300">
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
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-300"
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
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-zinc-600">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="font-display text-sm font-semibold text-zinc-300">Your bag is empty</p>
            <p className="mt-1 max-w-[200px] text-[11.5px] leading-relaxed text-zinc-500">
              Ask Genie AI or browse 120 safe restaurants to start building your order.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Restaurant Mini-Header with Image */}
            {cart.restaurant && (
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13131A]">
                <div className="relative h-20 w-full overflow-hidden">
                  <img
                    src={getCuisineImage(cart.restaurant.cuisine)}
                    alt={cart.restaurant.cuisine}
                    className="h-full w-full object-cover opacity-70"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#13131A] via-[#13131A]/40 to-transparent" />
                  <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-white">
                        {cart.restaurant.name}
                      </p>
                      <p className="text-[10.5px] text-zinc-300">
                        {cart.restaurant.cuisine} · {cart.restaurant.city}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300 backdrop-blur">
                      {cart.restaurant.is_open ? "Open" : "Closed"}
                    </span>
                  </div>
                </div>

                {/* Segmented ETA Bar */}
                <div className="p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                    <span className="inline-flex items-center gap-1 text-zinc-300">
                      <Clock className="h-3 w-3 text-[#FF5A1F]" />
                      <strong className="text-white">{cart.eta_minutes} min</strong> ETA
                    </span>
                    <span className="font-mono text-zinc-500">{cart.distance_km} km</span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      style={{ width: `${prepPct}%` }}
                      className="bg-[#FF5A1F]"
                      title={`Prep ${cart.prep_time_minutes}m`}
                    />
                    <div
                      style={{ width: `${100 - prepPct}%` }}
                      className="bg-amber-400"
                      title={`Travel ${cart.travel_time_minutes}m`}
                    />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[9.5px] text-zinc-500">
                    <span>Prep {cart.prep_time_minutes}m</span>
                    <span>Travel {cart.travel_time_minutes}m</span>
                  </div>
                </div>
              </div>
            )}

            {/* Cart Items */}
            <div className="space-y-2">
              {cart.items.map((item) => (
                <div
                  key={item.dish_id}
                  className="rounded-xl border border-white/[0.07] bg-[#13131A] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <DietMark vegType={item.veg_type} jainFriendly={item.jain_friendly} />
                        <p className="truncate text-xs font-semibold text-white">{item.name}</p>
                      </div>
                      <p className="mt-1 font-mono text-[10.5px] text-zinc-400">
                        ₹{item.unit_price_inr} × {item.quantity}
                      </p>
                      {item.notes && (
                        <p className="mt-0.5 text-[10px] text-orange-300">{item.notes}</p>
                      )}
                    </div>
                    <p className="font-mono text-xs font-bold text-white">
                      ₹{item.line_total_inr}
                    </p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="font-mono text-[9.5px] text-zinc-600">{item.dish_id}</span>
                    <div className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-black/40 p-0.5">
                      <button
                        onClick={() => handleQty(item.dish_id, item.quantity - 1)}
                        disabled={busy}
                        className="rounded p-1 text-zinc-300 hover:bg-white/10"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold text-white">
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
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#FF5A1F]/30 bg-[#FF5A1F]/10 py-2 text-xs font-semibold text-orange-200 transition hover:bg-[#FF5A1F]/20"
            >
              <Users className="h-3.5 w-3.5" />
              Share Group Order Link
            </button>

            {/* Budget Progress Meter */}
            <div className="rounded-xl border border-white/[0.07] bg-[#13131A] p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-400">Budget Meter</span>
                <span
                  className={`font-mono font-semibold ${
                    cart.requires_high_value_confirmation
                      ? "text-rose-300"
                      : cart.budget_exceeded
                        ? "text-amber-300"
                        : "text-emerald-300"
                  }`}
                >
                  ₹{cart.total_inr} / ₹{cart.default_budget_inr}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  style={{ width: `${budgetPct}%` }}
                  className={`h-full transition-all ${
                    cart.requires_high_value_confirmation
                      ? "bg-rose-500"
                      : cart.budget_exceeded
                        ? "bg-amber-400"
                        : "bg-emerald-400"
                  }`}
                />
              </div>
              {cart.budget_exceeded && (
                <p className="mt-1.5 flex items-center gap-1 text-[10.5px] text-amber-300">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  ₹{cart.budget_delta_inr} over default budget
                </p>
              )}
            </div>

            {cart.requires_high_value_confirmation && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/12 p-2.5 text-[11px] text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  Above ₹{cart.high_value_threshold_inr} limit — server requires an explicit{" "}
                  <strong>second confirmation</strong>.
                </span>
              </div>
            )}

            {/* Bill Breakdown */}
            <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#13131A] p-3 text-xs">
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
              <div className="flex justify-between border-t border-white/[0.08] pt-2 text-sm font-bold text-white">
                <span>Total</span>
                <span className="font-mono text-orange-300">₹{cart.total_inr}</span>
              </div>
            </div>

            {/* Minted Confirmation Token + Live TTL */}
            {preview && (
              <div className="space-y-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
                <div className="flex items-center justify-between font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Token Locked
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-emerald-300">
                    <Timer className="h-3 w-3" /> {fmtTtl}
                  </span>
                </div>
                <p className="break-all font-mono text-[9.5px] text-emerald-300/80">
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
        <div className="border-t border-white/[0.07] p-4">
          {!preview ? (
            <button
              onClick={handlePreview}
              disabled={busy}
              className="w-full rounded-xl bg-gradient-to-r from-[#FF5A1F] to-amber-500 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50 brand-glow"
            >
              {busy ? "Validating..." : `Preview Order · ₹${cart.total_inr}`}
            </button>
          ) : (
            <button
              onClick={handlePlace}
              disabled={busy || ttlLeft === 0}
              className={`w-full rounded-xl py-2.5 text-sm font-bold text-white transition disabled:opacity-50 ${
                preview.requires_high_value_confirmation && !hvConfirmed
                  ? "bg-amber-500 text-black hover:bg-amber-400"
                  : "bg-emerald-500 hover:bg-emerald-400"
              }`}
            >
              {busy
                ? "Placing..."
                : ttlLeft === 0
                  ? "Token Expired — Preview Again"
                  : preview.requires_high_value_confirmation && !hvConfirmed
                    ? `Step 2: Confirm ₹${preview.total_inr} (>₹2,000)`
                    : `Confirm & Place · ₹${preview.total_inr}`}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden w-80 shrink-0 border-l border-white/[0.07] lg:block xl:w-[340px]">
        {inner}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm lg:hidden">
          <div className="flex-1" onClick={onCloseMobile} />
          <div className="h-full w-full max-w-sm border-l border-white/10 shadow-2xl">{inner}</div>
        </div>
      )}
    </>
  );
}
