"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Loader2,
  Wrench,
  Info,
} from "lucide-react";
import type { ToolTrace } from "@/lib/types";

export function ToolCallTrace({ traces }: { traces: ToolTrace[] }) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  if (!traces || traces.length === 0) return null;

  const toggle = (id: string) =>
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="mb-3 space-y-1.5">
      {traces.map((tr) => {
        const isOpen = Boolean(expandedIds[tr.call_id]);
        const status = tr.guardrail_status || "info";
        const badgeStyles =
          status === "passed"
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            : status === "blocked"
              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
              : status === "warning"
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : status === "running"
                  ? "border-orange-500/30 bg-orange-500/10 text-orange-300"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-300";

        const Icon =
          status === "passed"
            ? ShieldCheck
            : status === "blocked"
              ? ShieldAlert
              : status === "warning"
                ? AlertTriangle
                : status === "running"
                  ? Loader2
                  : Info;

        return (
          <div
            key={tr.call_id}
            className="overflow-hidden rounded-xl border border-white/10 bg-[#0D1017]/90"
          >
            <button
              type="button"
              onClick={() => toggle(tr.call_id)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-white/5"
            >
              <div className="flex min-w-0 items-center gap-2">
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                )}
                <Wrench className="h-3 w-3 shrink-0 text-orange-400" />
                <span className="font-mono font-semibold text-zinc-100">
                  {tr.name}
                </span>
                {tr.summary && (
                  <span className="truncate text-zinc-400">{tr.summary}</span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {tr.duration_ms !== undefined && (
                  <span className="font-mono text-[10px] text-zinc-500">
                    {tr.duration_ms}ms
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase ${badgeStyles}`}
                >
                  <Icon
                    className={`h-2.5 w-2.5 ${status === "running" ? "animate-spin" : ""}`}
                  />
                  {status}
                </span>
              </div>
            </button>

            {isOpen && (
              <div className="space-y-2 border-t border-white/5 bg-black/30 p-3 font-mono text-[11px]">
                <div>
                  <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    Arguments
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-[#090B10] p-2 text-zinc-300">
                    {JSON.stringify(tr.args || {}, null, 2)}
                  </pre>
                </div>
                {tr.raw_result && (
                  <div>
                    <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
                      MCP Result
                    </div>
                    <pre className="max-h-56 overflow-auto rounded-lg bg-[#090B10] p-2 text-zinc-300">
                      {JSON.stringify(tr.raw_result, null, 2).slice(0, 2600)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
