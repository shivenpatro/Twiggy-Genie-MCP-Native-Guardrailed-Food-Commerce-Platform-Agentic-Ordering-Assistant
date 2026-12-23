"use client";

import { CloudRain, Sun, Cloud, Sparkles, History } from "lucide-react";
import type { PreferenceSummary, SuggestionContext } from "@/lib/types";

interface SuggestionChipsProps {
  context: SuggestionContext | null;
  preferences: PreferenceSummary | null;
  onSelectPrompt: (prompt: string) => void;
}

export function SuggestionChips({
  context,
  preferences,
  onSelectPrompt,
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
    <div className="space-y-2.5">
      {context && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-zinc-200">
            {weatherIcon}
            {context.weather.temp_c}°C · {context.weather.condition}
            {!context.weather.is_live && <span className="text-zinc-500">(est.)</span>}
          </span>
          <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono">
            {context.meal_band} · {context.ist_time}
          </span>
          <span className="hidden text-zinc-500 sm:inline">{context.tagline}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {preferences?.quick_reorder_prompt && preferences.frequent_dishes[0] && (
          <button
            onClick={() =>
              onSelectPrompt(
                `Order 1 ${preferences.frequent_dishes[0].name} from ${preferences.frequent_dishes[0].restaurant_id}`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/20"
          >
            <History className="h-3.5 w-3.5" />
            {preferences.quick_reorder_prompt}
          </button>
        )}

        {context?.chips.map((chip) => (
          <button
            key={chip.label}
            onClick={() => onSelectPrompt(chip.prompt)}
            title={chip.reason}
            className="group inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#131722] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-orange-500/40 hover:bg-orange-500/10 hover:text-orange-100"
          >
            <Sparkles className="h-3 w-3 text-orange-400 transition group-hover:scale-110" />
            {chip.label}
          </button>
        ))}
      </div>
    </div>
  );
}
