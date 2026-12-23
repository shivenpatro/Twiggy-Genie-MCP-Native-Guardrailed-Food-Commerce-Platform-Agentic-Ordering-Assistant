"use client";

import { useEffect, useState } from "react";
import { X, Users, Copy, Check, ShieldAlert, ArrowDownToLine, ExternalLink } from "lucide-react";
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

  // Live poll participant items every 3s while open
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#121620] p-6 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/20 text-orange-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Shared Group Order</h2>
            <p className="text-xs text-zinc-400">
              Friends add dishes via link. Merge enforces your safety guardrails strictly.
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading && !group && <p className="text-xs text-zinc-400">Creating share link...</p>}

        {group && (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/10 bg-[#0B0D12] p-3">
              <p className="text-[11px] font-medium text-zinc-400">
                Restaurant: <strong className="text-white">{group.restaurant.name}</strong>
              </p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 rounded-lg border border-white/10 bg-[#141824] px-2.5 py-1.5 font-mono text-xs text-orange-200"
                />
                <button
                  onClick={copyLink}
                  className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-400"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <a
                  href={`/group/${group.share_code}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-300 hover:text-white"
                  title="Open shared link"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Participant Picks ({group.item_count} item{group.item_count === 1 ? "" : "s"})
              </p>
              {group.items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
                  Waiting for friends to add dishes from the link...
                </p>
              ) : (
                group.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-[#161B26] px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {it.quantity}x {it.dish_name}
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        Added by <strong className="text-orange-300">{it.participant_name}</strong>{" "}
                        ({it.participant_diet})
                      </p>
                    </div>
                    <span className="font-mono text-zinc-200">₹{it.line_total_inr}</span>
                  </div>
                ))
              )}
            </div>

            {mergeReport && (
              <div className="space-y-2 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                <p className="font-semibold text-emerald-300">
                  Merged {mergeReport.merged_count} safe item(s) into your cart.
                </p>
                {mergeReport.rejected.length > 0 && (
                  <div className="space-y-1 text-rose-300">
                    <p className="flex items-center gap-1 font-semibold">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Strictly blocked {mergeReport.rejected.length} unsafe item(s):
                    </p>
                    {mergeReport.rejected.map((r, i) => (
                      <p key={i} className="text-[11px] text-rose-200/90">
                        • {r.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={handleMerge}
              disabled={loading || group.items.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-400 disabled:opacity-40"
            >
              <ArrowDownToLine className="h-4 w-4" />
              Merge Safe Items into My Cart (Strict Guardrails)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
