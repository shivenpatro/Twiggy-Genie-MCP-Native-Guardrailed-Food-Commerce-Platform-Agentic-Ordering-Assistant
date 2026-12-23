"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Copy, Check } from "lucide-react";
import type { ToolTrace } from "@/lib/types";

/** Monospace editorial protocol log for MCP tool calls. */
export function ToolCallTrace({ traces }: { traces: ToolTrace[] }) {
  const [groupOpen, setGroupOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!traces || traces.length === 0) return null;

  const isRunning = traces.some((t) => t.guardrail_status === "running");
  const blockedCount = traces.filter((t) => t.guardrail_status === "blocked").length;
  const warnCount = traces.filter((t) => t.guardrail_status === "warning").length;
  const totalMs = traces.reduce((acc, t) => acc + (t.duration_ms || 0), 0);

  const copyPayload = async (id: string, payload: unknown) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="mb-3 border border-[#D5CBB9] bg-[#F8F4EC]">
      <button
        type="button"
        onClick={() => setGroupOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-[10.5px] transition hover:bg-[#EFE9DC]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="uppercase tracking-[0.14em] text-[#5A6258]">
            {isRunning ? "LOG / EXECUTING" : `LOG / ${traces.length} CALL${traces.length === 1 ? "" : "S"}`}
          </span>
          {!isRunning && totalMs > 0 && <span className="text-[#16211A]">{totalMs}ms</span>}
          <span className="hidden truncate text-[#5A6258] sm:inline">
            {traces.map((t) => t.name).join(" → ")}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest ${
              blockedCount > 0
                ? "bg-[#B8472A] text-[#FFFDF9]"
                : warnCount > 0
                  ? "bg-[#9F7014] text-[#FFFDF9]"
                  : isRunning
                    ? "bg-[#16211A] text-[#F4EFE6] animate-pulse-line"
                    : "bg-[#1D4331] text-[#F4EFE6]"
            }`}
          >
            {blockedCount > 0
              ? `${blockedCount} BLOCK`
              : warnCount > 0
                ? `${warnCount} WARN`
                : isRunning
                  ? "RUN"
                  : "VERIFIED"}
          </span>
          {groupOpen ? (
            <ChevronDown className="h-3 w-3 text-[#5A6258]" />
          ) : (
            <ChevronRight className="h-3 w-3 text-[#5A6258]" />
          )}
        </div>
      </button>

      {groupOpen && (
        <div className="divide-y divide-[#DFD6C5] border-t border-[#D5CBB9]">
          {traces.map((tr, idx) => {
            const isOpen = expandedId === tr.call_id;
            const status = tr.guardrail_status || "info";
            const statusColor =
              status === "passed"
                ? "text-[#1D4331]"
                : status === "blocked"
                  ? "text-[#B8472A]"
                  : status === "warning"
                    ? "text-[#9F7014]"
                    : "text-[#5A6258]";

            return (
              <div key={tr.call_id} className="bg-[#FFFDF9]">
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : tr.call_id)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left font-mono text-[10.5px] transition hover:bg-[#F8F4EC]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-[#8D8576]">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="font-semibold text-[#16211A]">{tr.name}</span>
                    {tr.summary && (
                      <span className="truncate font-sans text-[11px] text-[#5A6258]">
                        {tr.summary}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[#8D8576]">
                      {tr.duration_ms !== undefined ? `${tr.duration_ms}ms` : "—"}
                    </span>
                    <span className={`font-semibold uppercase tracking-wider ${statusColor}`}>
                      {status}
                    </span>
                  </div>
                </button>

                {isOpen && (
                  <div className="space-y-2 border-t border-[#E6DDD0] bg-[#16211A] p-3 font-mono text-[10px] text-[#E6E0D3]">
                    <div className="flex items-center justify-between">
                      <span className="uppercase tracking-[0.18em] text-[#94A196]">Arguments</span>
                      <button
                        type="button"
                        onClick={() =>
                          copyPayload(tr.call_id, { args: tr.args, result: tr.raw_result })
                        }
                        className="inline-flex items-center gap-1 border border-[#3A4A3F] px-2 py-0.5 text-[9.5px] uppercase text-[#E6E0D3] hover:bg-[#233329]"
                      >
                        {copiedId === tr.call_id ? (
                          <><Check className="h-2.5 w-2.5" /> Copied</>
                        ) : (
                          <><Copy className="h-2.5 w-2.5" /> Copy</>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-36 overflow-auto bg-[#0F1612] p-2.5 text-[#D8E5DB]">
                      {JSON.stringify(tr.args || {}, null, 2)}
                    </pre>
                    {tr.raw_result && (
                      <>
                        <div className="uppercase tracking-[0.18em] text-[#94A196]">Response</div>
                        <pre className="max-h-48 overflow-auto bg-[#0F1612] p-2.5 text-[#D8E5DB]">
                          {JSON.stringify(tr.raw_result, null, 2).slice(0, 2600)}
                        </pre>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
