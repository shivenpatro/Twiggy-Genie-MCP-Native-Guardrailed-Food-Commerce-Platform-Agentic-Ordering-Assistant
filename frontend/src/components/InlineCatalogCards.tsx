"use client";

import { useState } from "react";
import { Star, Clock, ShieldCheck, Plus, ArrowUpRight } from "lucide-react";
import { getCuisineImage } from "@/lib/cuisine";
import type { ToolTrace } from "@/lib/types";
import { DietMark, SpiceMeter } from "./DietMark";

interface ExtractedRestaurant {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
  eta_minutes: number;
  is_open: boolean;
  injection_sanitized?: boolean;
  top_safe_dishes?: {
    id: string;
    name: string;
    price: number;
    veg_type: string;
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    eta_minutes: number;
  }[];
}

export function InlineCatalogCards({
  traces,
  onQuickAdd,
  onInspectRestaurant,
}: {
  traces: ToolTrace[];
  onQuickAdd: (dishId: string, dishName: string) => Promise<void>;
  onInspectRestaurant: (restaurantId: string) => void;
}) {
  const [addingId, setAddingId] = useState<string | null>(null);

  const cards: ExtractedRestaurant[] = [];
  const seen = new Set<string>();
  for (const tr of traces || []) {
    if (tr.name === "search_restaurants" && tr.raw_result?.ok) {
      const list = (tr.raw_result.restaurants as ExtractedRestaurant[]) || [];
      for (const r of list.slice(0, 4)) {
        if (r?.id && !seen.has(r.id)) {
          seen.add(r.id);
          cards.push(r);
        }
      }
    }
  }

  if (cards.length === 0) return null;

  const handleAdd = async (id: string, name: string) => {
    setAddingId(id);
    try {
      await onQuickAdd(id, name);
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
      {cards.map((r) => {
        const topDish = r.top_safe_dishes?.[0];
        return (
          <div
            key={r.id}
            className="w-60 shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#14141A] transition hover:border-[#FF5A1F]/40"
          >
            <div className="relative h-24 w-full overflow-hidden">
              <img
                src={getCuisineImage(r.cuisine)}
                alt={r.cuisine}
                className="h-full w-full object-cover opacity-90"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14141A] via-[#14141A]/35 to-transparent" />
              <div className="absolute left-2 top-2 flex items-center gap-1">
                <span className="inline-flex items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur">
                  <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {r.rating}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-100 backdrop-blur">
                  <Clock className="h-2.5 w-2.5 text-[#FF5A1F]" /> {r.eta_minutes}m
                </span>
              </div>
              {r.injection_sanitized && (
                <span
                  title="Prompt injection stripped by Twiggy Guardrail Engine"
                  className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-full border border-emerald-400/40 bg-emerald-950/90 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300"
                >
                  <ShieldCheck className="h-2.5 w-2.5" /> Shielded
                </span>
              )}
              <button
                onClick={() => onInspectRestaurant(r.id)}
                className="absolute bottom-1.5 right-2 inline-flex items-center gap-0.5 rounded-md bg-white/10 px-1.5 py-0.5 text-[9.5px] font-medium text-white backdrop-blur hover:bg-[#FF5A1F]"
              >
                Menu <ArrowUpRight className="h-2.5 w-2.5" />
              </button>
            </div>

            <div className="p-2.5">
              <p className="truncate font-display text-xs font-bold text-white">{r.name}</p>
              <p className="text-[10px] text-zinc-400">{r.cuisine}</p>

              {topDish && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-2 py-1.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <DietMark vegType={topDish.veg_type} jainFriendly={topDish.jain_friendly} />
                      <span className="truncate text-[10.5px] font-medium text-zinc-100">
                        {topDish.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="font-mono text-[10.5px] font-bold text-orange-300">
                        ₹{topDish.price}
                      </span>
                      <SpiceMeter level={topDish.spice_level} />
                    </div>
                  </div>
                  <button
                    disabled={addingId === topDish.id}
                    onClick={() => handleAdd(topDish.id, topDish.name)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FF5A1F] text-white shadow transition hover:bg-[#FF7038] disabled:opacity-50"
                    title={`Add ${topDish.name} to cart`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
