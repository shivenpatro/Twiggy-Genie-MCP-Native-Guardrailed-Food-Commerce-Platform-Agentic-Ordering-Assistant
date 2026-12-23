"use client";

import { Flame, Leaf } from "lucide-react";

/** Authentic Indian FSSAI-style Veg / Egg / Non-Veg square-and-dot mark. */
export function DietMark({
  vegType,
  jainFriendly = false,
  showLabel = false,
}: {
  vegType: string;
  jainFriendly?: boolean;
  showLabel?: boolean;
}) {
  const norm = (vegType || "veg").toLowerCase();
  const isVeg = norm === "veg";
  const isEgg = norm === "egg" || norm === "eggetarian";
  const colorBorder = isVeg
    ? "border-emerald-400"
    : isEgg
      ? "border-amber-400"
      : "border-rose-400";
  const colorDot = isVeg
    ? "bg-emerald-400"
    : isEgg
      ? "bg-amber-400"
      : "bg-rose-400";
  const label = isVeg ? (jainFriendly ? "Jain Veg" : "Veg") : isEgg ? "Egg" : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        title={label}
        className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${colorBorder}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${colorDot}`} />
      </span>
      {showLabel && (
        <span className="text-[11px] font-medium text-zinc-300">{label}</span>
      )}
      {jainFriendly && (
        <span className="inline-flex items-center gap-0.5 rounded-full border border-lime-500/35 bg-lime-500/12 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-lime-300">
          <Leaf className="h-2.5 w-2.5" /> Jain
        </span>
      )}
    </span>
  );
}

/** 0-5 spice level indicator using crisp flames. */
export function SpiceMeter({ level }: { level: number }) {
  const safe = Math.max(0, Math.min(5, Math.round(level || 0)));
  if (safe === 0) {
    return (
      <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
        Mild
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5" title={`Spice level ${safe}/5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Flame
          key={i}
          className={`h-2.5 w-2.5 ${
            i < safe
              ? safe >= 4
                ? "fill-rose-500 text-rose-400"
                : "fill-[#FF5A1F] text-[#FF5A1F]"
              : "text-zinc-700"
          }`}
        />
      ))}
    </span>
  );
}
