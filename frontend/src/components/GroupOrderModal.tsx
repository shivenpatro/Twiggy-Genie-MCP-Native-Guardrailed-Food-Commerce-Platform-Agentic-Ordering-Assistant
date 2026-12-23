"use client";

import { useEffect, useState } from "react";
import { X, Copy, Check, ExternalLink } from "lucide-react";
import { createGroupOrderApi, getGroupOrderPublicApi, mergeGroupOrderApi } from "@/lib/api";
import type { CartState, GroupOrderData } from "@/lib/types";

interface GroupOrderModalProps {
  open: boolean;
  restaurantId?: string;
  onClose: () => void;
  onMerged: (cart: CartState) => void;
}

export function GroupOrderModal({
  open,
  restaurantId,
  onClose,
  onMerged,
}: GroupOrderModalProps) {
  const [group, setGroup] = useState<GroupOrderData | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mergeReport, setMergeReport] = useState<{
    merged_count: number;
    rejected: { participant_name: string; dish_name: string; message: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || group) return;
    setLoading(true);
    setError(null);
    createGroupOrderApi(restaurantId)
      .then((res) => setGroup(res.group_order))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not start group order"))
      .finally(() => setLoading(false));
  }, [open, restaurantId, group]);

  useEffect(() => {
    if (!open || !group) return;
    const id = setInterval(() => {
      getGroupOrderPublicApi(group.share_code)
        .then((res) => setGroup(res.group_order))
        .catch(() => {});
    }, 3000);
    return () => clearInterval(id);
  }, [open, group?.share_code]);

  if (!open) return null;

  const shareUrl =
    group && typeof window !== "undefined"
      ? `${window.location.origin}/group/${group.share_code}`
      : "";

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleMerge = async () => {
    if (!group) return;
    setLoading(true);
    setError(null);
    try {
      const res = await mergeGroupOrderApi(group.share_code);
      setMergeReport({ merged_count: res.merged_count, rejected: res.rejected });
      onMerged(res.cart);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merge failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#16211A]/65 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-lg border border-[#16211A] bg-[#FFFDF9] p-6 shadow-[8px_8px_0px_#16211A] animate-ticket-slide">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 text-[#5A6258] hover:text-[#16211A]"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#B8472A]">
          Shared Table Slip
        </p>
        <h2 className="mt-1 font-display text-2xl font-bold text-[#16211A]">
          Group Order Link
        </h2>
        <p className="mt-1 text-xs text-[#5A6258]">
          Strict Block on Merge keeps any host-unsafe dish out of your final ticket.
        </p>

        {error && (
          <p className="mt-3 border border-[#B8472A] bg-[#F6E7E2] px-3 py-2 font-mono text-[10.5px] text-[#B8472A]">
            {error}
          </p>
        )}

        {loading && !group && (
          <p className="mt-4 font-mono text-xs text-[#5A6258]">Issuing share code...</p>
        )}

        {group && (
          <div className="mt-5 space-y-4">
            <div className="border border-[#D5CBB9] bg-[#FAF7F2] p-3">
              <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                {group.restaurant.name} · #{group.share_code}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 border border-[#D5CBB9] bg-[#FFFDF9] px-2.5 py-1.5 font-mono text-[11px] text-[#16211A]"
                />
                <button
                  onClick={copyLink}
                  className="inline-flex items-center gap-1 border border-[#16211A] bg-[#1D4331] px-3 py-1.5 font-mono text-[10px] font-semibold uppercase text-[#F4EFE6]"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <a
                  href={`/group/${group.share_code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="border border-[#D5CBB9] bg-[#FFFDF9] p-1.5 text-[#16211A] hover:border-[#16211A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            <div className="max-h-52 space-y-2 overflow-y-auto">
              <p className="font-mono text-[9.5px] uppercase tracking-widest text-[#5A6258]">
                Guest Picks ({group.item_count})
              </p>
              {group.items.length === 0 ? (
                <p className="border border-dashed border-[#C8BEAC] p-5 text-center font-display text-sm italic text-[#5A6258]">
                  Waiting for friends to punch in items...
                </p>
              ) : (
                group.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-baseline justify-between border-b border-dashed border-[#D5CBB9] pb-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#16211A]">
                        {it.quantity}× {it.dish_name}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-[#5A6258]">
                        {it.participant_name} ({it.participant_diet})
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-[#16211A]">₹{it.line_total_inr}</span>
                  </div>
                ))
              )}
            </div>

            {mergeReport && (
              <div className="space-y-1.5 border border-[#16211A] bg-[#FAF7F2] p-3 font-mono text-[10.5px]">
                <p className="font-semibold text-[#1D4331]">
                  MERGED {mergeReport.merged_count} SAFE ITEM(S)
                </p>
                {mergeReport.rejected.map((r, i) => (
                  <p key={i} className="text-[#B8472A]">
                    BLOCKED: {r.message}
                  </p>
                ))}
              </div>
            )}

            <button
              onClick={handleMerge}
              disabled={loading || group.items.length === 0}
              className="w-full border border-[#16211A] bg-[#1D4331] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6] shadow-[3px_3px_0px_#16211A] disabled:opacity-40"
            >
              Merge Safe Items Into Ticket
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
