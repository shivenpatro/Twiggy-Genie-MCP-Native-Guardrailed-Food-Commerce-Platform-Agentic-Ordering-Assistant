"use client";

import { CloudRain, Sun, Cloud, Sparkles, History } from "lucide-react";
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
  const weatherIcon =
    context?.weather.kind === "rain" ? (
      <CloudRain className="h-3.5 w-3.5 text-sky-400" />
    ) : context?.weather.kind === "cloudy" ? (
      <Cloud className="h-3.5 w-3.5 text-zinc-300" />
    ) : (
      <Sun className="h-3.5 w-3.5 text-amber-400" />
    );

  return (
    <div className={compact ? "flex items-center gap-2 overflow-x-auto no-scrollbar" : "space-y-2.5"}>
      {context && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-zinc-100">
            {weatherIcon}
            <span className="font-semibold">{context.weather.temp_c}°C</span>
            <span className="text-zinc-400">{context.weather.condition}</span>
          </span>
          <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] text-zinc-300">
            {context.meal_band} · {context.ist_time}
          </span>
          {!compact && (
            <span className="hidden text-xs text-zinc-500 sm:inline">{context.tagline}</span>
          )}
        </div>
      )}

      <div className={compact ? "flex shrink-0 gap-1.5" : "flex flex-wrap gap-2"}>
        {preferences?.quick_reorder_prompt && preferences.frequent_dishes[0] && (
          <button
            onClick={() =>
              onSelectPrompt(
                `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-3 py-1.5 text-[11.5px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
          >
            <History className="h-3.5 w-3.5" />
            {compact ? "Reorder Usual" : preferences.quick_reorder_prompt}
          </button>
        )}

        {context?.chips.map((chip) => (
          <button
            key={chip.label}
            onClick={() => onSelectPrompt(chip.prompt)}
            title={chip.reason}
            className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#14141A] px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:border-[#FF5A1F]/45 hover:bg-[#FF5A1F]/12 hover:text-orange-100"
          >
            <Sparkles className="h-3 w-3 text-[#FF5A1F] transition group-hover:scale-110" />
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}
