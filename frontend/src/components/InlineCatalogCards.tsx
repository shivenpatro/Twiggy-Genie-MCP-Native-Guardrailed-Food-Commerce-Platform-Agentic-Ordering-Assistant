"use client";

import { useState } from "react";
import { Plus, ArrowUpRight } from "lucide-react";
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
    <div className="mt-3.5 flex gap-3 overflow-x-auto pb-1 no-scrollbar">
      {cards.map((r) => {
        const topDish = r.top_safe_dishes?.[0];
        return (
          <div
            key={r.id}
            className="print-card print-card-interactive w-60 shrink-0 overflow-hidden"
          >
            <div className="relative h-24 w-full overflow-hidden border-b border-[#D5CBB9]">
              <img
                src={getCuisineImage(r.cuisine)}
                alt={r.cuisine}
                className="h-full w-full object-cover transition duration-500 hover:scale-105"
              />
              {r.injection_sanitized && (
                <span className="absolute left-2 top-2 bg-[#1D4331] px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-widest text-[#F4EFE6]">
                  Sanitized
                </span>
              )}
              <button
                onClick={() => onInspectRestaurant(r.id)}
                className="absolute bottom-2 right-2 inline-flex items-center gap-0.5 bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#16211A] hover:bg-[#1D4331] hover:text-[#F4EFE6]"
              >
                Menu <ArrowUpRight className="h-2.5 w-2.5" />
              </button>
            </div>

            <div className="p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate font-display text-[14px] font-bold text-[#16211A]">
                  {r.name}
                </p>
                <span className="shrink-0 font-mono text-[10px] text-[#9F7014]">
                  {r.rating.toFixed(1)}
                </span>
              </div>
              <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                {r.cuisine} · {r.eta_minutes}m
              </p>

              {topDish && (
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-[#D5CBB9] pt-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <DietMark vegType={topDish.veg_type} jainFriendly={topDish.jain_friendly} />
                      <span className="truncate text-[11px] font-medium text-[#16211A]">
                        {topDish.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#B8472A]">
                        ₹{topDish.price}
                      </span>
                      <SpiceMeter level={topDish.spice_level} />
                    </div>
                  </div>
                  <button
                    disabled={addingId === topDish.id}
                    onClick={() => handleAdd(topDish.id, topDish.name)}
                    aria-label={`Add ${topDish.name}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center border border-[#16211A] bg-[#1D4331] text-[#F4EFE6] transition hover:bg-[#16211A] disabled:opacity-40"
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
