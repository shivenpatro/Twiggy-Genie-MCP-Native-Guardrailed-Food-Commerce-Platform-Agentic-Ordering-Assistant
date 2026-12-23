"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, Trash2, Users, X } from "lucide-react";
import { clearCartApi, patchCartItemApi, placeOrderApi, previewOrderApi } from "@/lib/api";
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

/** Authentic perforated Kitchen Order Ticket (KOT) cart sidebar. */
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

  useEffect(() => {
    if (!preview?.expires_at) {
      setTtlLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(
        0,
        Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000)
      );
      setTtlLeft(rem);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [preview?.expires_at]);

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
      setError(err instanceof Error ? err.message : "Failed to update ticket");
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
    <div className="flex h-full flex-col bg-[#EFE9DC] p-3.5">
      {/* The Paper Ticket Sheet */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col border border-b-0 border-[#16211A] bg-[#FFFDF9]">
          {/* Receipt Masthead */}
          <div className="flex items-start justify-between border-b border-dashed border-[#16211A]/30 px-4 py-3.5">
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-[#5A6258]">
                Kitchen Order Ticket
              </p>
              <p className="mt-0.5 font-display text-lg font-bold leading-tight text-[#16211A]">
                {cart && !cart.empty ? `${cart.item_count} item${cart.item_count === 1 ? "" : "s"}` : "Blank Slip"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {cart && !cart.empty && (
                <button
                  onClick={handleClear}
                  disabled={busy}
                  title="Void ticket"
                  className="p-1.5 text-[#5A6258] transition hover:text-[#B8472A]"
                >
                  <Trash2 className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>
              )}
              <button
                onClick={onCloseMobile}
                aria-label="Close ticket"
                className="p-1.5 text-[#5A6258] hover:text-[#16211A] lg:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4">
            {!cart || cart.empty ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 h-px w-10 bg-[#D5CBB9]" />
                <p className="font-display text-base italic text-[#5A6258]">Nothing punched in yet.</p>
                <p className="mt-1.5 max-w-[190px] font-mono text-[10px] leading-relaxed text-[#8A8374]">
                  Select dishes from Dispatch or the Kitchen Index to print your chit.
                </p>
                <div className="mt-3 h-px w-10 bg-[#D5CBB9]" />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Restaurant Stamp */}
                {cart.restaurant && (
                  <div className="border-b border-dashed border-[#16211A]/25 pb-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-display text-[15px] font-bold text-[#16211A]">
                        {cart.restaurant.name}
                      </p>
                      <span className="shrink-0 font-mono text-[9px] font-semibold uppercase tracking-widest text-[#1D4331]">
                        {cart.restaurant.is_open ? "OPEN" : "CLOSED"}
                      </span>
                    </div>
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                      {cart.restaurant.id} / {cart.restaurant.cuisine}
                    </p>

                    {/* Minimal Hairline ETA Breakdown */}
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between font-mono text-[9.5px] text-[#5A6258]">
                        <span>ETA {cart.eta_minutes} MIN</span>
                        <span>{cart.distance_km} KM</span>
                      </div>
                      <div className="flex h-[3px] w-full bg-[#E6DDD0]">
                        <div style={{ width: `${prepPct}%` }} className="bg-[#1D4331]" />
                        <div style={{ width: `${100 - prepPct}%` }} className="bg-[#9F7014]" />
                      </div>
                      <div className="mt-1 flex justify-between font-mono text-[9px] text-[#8A8374]">
                        <span>PREP {cart.prep_time_minutes}M</span>
                        <span>RIDE {cart.travel_time_minutes}M</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Dotted-Leader Ticket Line Items */}
                <div className="space-y-3">
                  {cart.items.map((item) => (
                    <div key={item.dish_id} className="animate-ticket-slide">
                      <div className="flex items-baseline">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <DietMark vegType={item.veg_type} jainFriendly={item.jain_friendly} />
                          <span className="truncate text-[12.5px] font-semibold text-[#16211A]">
                            {item.name}
                          </span>
                        </div>
                        <span className="dotted-leader" />
                        <span className="shrink-0 font-mono text-[12px] font-semibold text-[#16211A]">
                          ₹{item.line_total_inr}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between pl-4">
                        <span className="font-mono text-[9.5px] text-[#8A8374]">
                          {item.dish_id} · ₹{item.unit_price_inr} ea
                          {item.notes ? ` · ${item.notes}` : ""}
                        </span>
                        <div className="inline-flex items-center border border-[#D5CBB9]">
                          <button
                            onClick={() => handleQty(item.dish_id, item.quantity - 1)}
                            disabled={busy}
                            className="px-1.5 py-0.5 text-[#16211A] hover:bg-[#EFE9DC]"
                          >
                            <Minus className="h-2.5 w-2.5" />
                          </button>
                          <span className="w-6 border-x border-[#D5CBB9] text-center font-mono text-[10.5px] font-semibold text-[#16211A]">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => handleQty(item.dish_id, item.quantity + 1)}
                            disabled={busy}
                            className="px-1.5 py-0.5 text-[#16211A] hover:bg-[#EFE9DC]"
                          >
                            <Plus className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Group Share Action */}
                <button
                  onClick={onOpenGroupOrder}
                  className="flex w-full items-center justify-center gap-2 border border-[#16211A]/35 bg-[#FAF7F2] py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#16211A] transition hover:border-[#16211A] hover:bg-[#EFE9DC]"
                >
                  <Users className="h-3 w-3 stroke-[1.75]" />
                  Share Group Link
                </button>

                {/* Budget Rule Meter */}
                <div className="border-t border-dashed border-[#16211A]/25 pt-3">
                  <div className="mb-1 flex justify-between font-mono text-[9.5px] uppercase tracking-wider">
                    <span className="text-[#5A6258]">Budget Limit</span>
                    <span
                      className={
                        cart.requires_high_value_confirmation
                          ? "font-semibold text-[#B8472A]"
                          : cart.budget_exceeded
                            ? "font-semibold text-[#9F7014]"
                            : "font-semibold text-[#1D4331]"
                      }
                    >
                      ₹{cart.total_inr} / ₹{cart.default_budget_inr}
                    </span>
                  </div>
                  <div className="h-[2px] w-full bg-[#E6DDD0]">
                    <div
                      style={{ width: `${budgetPct}%` }}
                      className={`h-full transition-all duration-300 ${
                        cart.requires_high_value_confirmation
                          ? "bg-[#B8472A]"
                          : cart.budget_exceeded
                            ? "bg-[#9F7014]"
                            : "bg-[#1D4331]"
                      }`}
                    />
                  </div>
                  {cart.budget_exceeded && (
                    <p className="mt-1.5 font-mono text-[9.5px] text-[#9F7014]">
                      OVER BY ₹{cart.budget_delta_inr}
                    </p>
                  )}
                  {cart.requires_high_value_confirmation && (
                    <p className="mt-1.5 border border-[#B8472A] bg-[#F6E7E2] px-2 py-1.5 font-mono text-[9.5px] leading-snug text-[#B8472A]">
                      ABOVE ₹{cart.high_value_threshold_inr} — SECOND CONFIRMATION REQUIRED
                    </p>
                  )}
                </div>

                {/* Thermal Totals */}
                <div className="space-y-1 border-t border-dashed border-[#16211A]/25 pt-3 font-mono text-[11px]">
                  <div className="flex items-baseline text-[#5A6258]">
                    <span>SUBTOTAL</span>
                    <span className="dotted-leader" />
                    <span className="text-[#16211A]">₹{cart.subtotal_inr}</span>
                  </div>
                  <div className="flex items-baseline text-[#5A6258]">
                    <span>GST 5%</span>
                    <span className="dotted-leader" />
                    <span className="text-[#16211A]">₹{cart.gst_inr}</span>
                  </div>
                  <div className="flex items-baseline text-[#5A6258]">
                    <span>DELIVERY</span>
                    <span className="dotted-leader" />
                    <span className="text-[#16211A]">
                      {cart.delivery_fee_inr === 0 ? "FREE" : `₹${cart.delivery_fee_inr}`}
                    </span>
                  </div>
                  <div className="flex items-baseline border-t border-[#16211A] pt-2 text-[14px] font-bold text-[#16211A]">
                    <span>TOTAL</span>
                    <span className="dotted-leader" />
                    <span>₹{cart.total_inr}</span>
                  </div>
                </div>

                {/* Rubber Ink Stamp when Preview Token is Minted */}
                {preview && (
                  <div className="relative overflow-hidden border border-[#1D4331] bg-[#E6EEE9] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#1D4331]">
                        TOKEN LOCKED
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#1D4331]">
                        {fmtTtl}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-[9px] text-[#355B48]">
                      {preview.confirmation_id}
                    </p>
                    <div className="animate-stamp pointer-events-none absolute bottom-1.5 right-2 border-[1.5px] border-[#1D4331] px-1.5 py-px font-mono text-[8px] font-bold uppercase tracking-[0.2em] text-[#1D4331]">
                      VERIFIED
                    </div>
                  </div>
                )}

                {error && (
                  <p className="border border-[#B8472A] bg-[#F6E7E2] px-2.5 py-2 font-mono text-[10px] text-[#B8472A]">
                    {error}
                  </p>
                )}
              </div>
            )}
          </div>

          {cart && !cart.empty && (
            <div className="border-t border-dashed border-[#16211A]/30 px-4 py-3">
              {!preview ? (
                <button
                  onClick={handlePreview}
                  disabled={busy}
                  className="w-full border border-[#16211A] bg-[#1D4331] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6] shadow-[3px_3px_0px_#16211A] transition hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50"
                >
                  {busy ? "Checking Rules..." : `Preview Ticket · ₹${cart.total_inr}`}
                </button>
              ) : (
                <button
                  onClick={handlePlace}
                  disabled={busy || ttlLeft === 0}
                  className={`w-full border border-[#16211A] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] shadow-[3px_3px_0px_#16211A] transition disabled:opacity-50 ${
                    preview.requires_high_value_confirmation && !hvConfirmed
                      ? "bg-[#9F7014] text-[#FFFDF9]"
                      : "bg-[#B8472A] text-[#FFFDF9]"
                  }`}
                >
                  {busy
                    ? "Dispatching..."
                    : ttlLeft === 0
                      ? "Expired — Preview Again"
                      : preview.requires_high_value_confirmation && !hvConfirmed
                        ? `Confirm >₹2,000 · ₹${preview.total_inr}`
                        : `Dispatch Order · ₹${preview.total_inr}`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Serrated Thermal Bottom Edge */}
        <div className="ticket-edge -mt-px" aria-hidden="true" />
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-80 shrink-0 border-l border-[#D5CBB9] lg:block xl:w-[348px]">
        {inner}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#16211A]/60 backdrop-blur-[2px] lg:hidden">
          <div className="flex-1" onClick={onCloseMobile} />
          <div className="h-full w-full max-w-sm border-l border-[#16211A] shadow-2xl">
            {inner}
          </div>
        </div>
      )}
    </>
  );
}
