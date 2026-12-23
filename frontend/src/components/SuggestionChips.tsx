"use client";

import { ArrowUpRight } from "lucide-react";
import type { PreferenceSummary, SuggestionContext } from "@/lib/types";

interface SuggestionChipsProps {
  context: SuggestionContext | null;
  preferences: PreferenceSummary | null;
  onSelectPrompt: (prompt: string) => void;
  compact?: boolean;
}

export function SuggestionChips({
  context,
  preferences,
  onSelectPrompt,
  compact = false,
}: SuggestionChipsProps) {
  if (compact) {
    return (
      <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-0.5">
        {context && (
          <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A6258]">
            {context.weather.temp_c}°C {context.weather.condition} / {context.meal_band}
          </span>
        )}
        {preferences?.quick_reorder_prompt && preferences.frequent_dishes[0] && (
          <button
            onClick={() =>
              onSelectPrompt(
                `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
              )
            }
            className="shrink-0 border-b border-[#B8472A] pb-0.5 text-[11.5px] font-medium text-[#B8472A] transition hover:opacity-75"
          >
            Reorder {preferences.frequent_dishes[0].name}
          </button>
        )}
        {context?.chips.map((chip) => (
          <button
            key={chip.label}
            onClick={() => onSelectPrompt(chip.prompt)}
            className="shrink-0 border-b border-[#D5CBB9] pb-0.5 text-[11.5px] font-medium text-[#16211A] transition hover:border-[#1D4331] hover:text-[#1D4331]"
          >
            {chip.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {context && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#5A6258]">
          <span>{context.city}</span>
          <span className="text-[#C8BEAC]">/</span>
          <span className="text-[#16211A] font-medium">
            {context.weather.temp_c}°C {context.weather.condition}
          </span>
          <span className="text-[#C8BEAC]">/</span>
          <span>
            {context.meal_band} · {context.ist_time}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-y-1.5 sm:grid-cols-2 sm:gap-x-6">
        {preferences?.quick_reorder_prompt && preferences.frequent_dishes[0] && (
          <button
            onClick={() =>
              onSelectPrompt(
                `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
              )
            }
            className="group flex items-center justify-between border-b border-[#B8472A]/40 py-2 text-left text-[13px] font-medium text-[#B8472A] transition hover:border-[#B8472A]"
          >
            <span className="truncate">{preferences.quick_reorder_prompt}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        )}
        {context?.chips.map((chip) => (
          <button
            key={chip.label}
            onClick={() => onSelectPrompt(chip.prompt)}
            title={chip.reason}
            className="group flex items-center justify-between border-b border-[#D5CBB9] py-2 text-left text-[13px] font-medium text-[#16211A] transition hover:border-[#1D4331] hover:text-[#1D4331]"
          >
            <span className="truncate">{chip.label}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#5A6258] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#1D4331]" />
          </button>
        ))}
      </div>
    </div>
  );
}
