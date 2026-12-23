"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Loader2,
  Cpu,
  Copy,
  Check,
  Info,
} from "lucide-react";
import type { ToolTrace } from "@/lib/types";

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
    <div className="mb-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0B0F]/90">
      {/* Compact Grouped Summary Header */}
      <button
        type="button"
        onClick={() => setGroupOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] transition hover:bg-white/[0.03]"
      >
        <div className="flex min-w-0 items-center gap-2">
          <Cpu className={`h-3.5 w-3.5 shrink-0 ${isRunning ? "animate-pulse text-[#FF5A1F]" : "text-zinc-400"}`} />
          <span className="font-semibold text-zinc-200">
            {isRunning
              ? `Running ${traces[traces.length - 1]?.name}...`
              : `${traces.length} MCP call${traces.length === 1 ? "" : "s"}`}
          </span>
          {!isRunning && totalMs > 0 && (
            <span className="font-mono text-[10px] text-zinc-500">· {totalMs}ms</span>
          )}
          <span className="hidden truncate text-[10px] text-zinc-500 sm:inline">
            ({traces.map((t) => t.name).join(" → ")})
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {blockedCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-rose-300">
              <ShieldAlert className="h-2.5 w-2.5" /> {blockedCount} blocked
            </span>
          ) : warnCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-amber-300">
              <AlertTriangle className="h-2.5 w-2.5" /> {warnCount} warn
            </span>
          ) : isRunning ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF5A1F]" />
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-emerald-300">
              <ShieldCheck className="h-2.5 w-2.5" /> Verified
            </span>
          )}
          {groupOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
          )}
        </div>
      </button>

      {/* Expandable Vertical Stepper Timeline */}
      {groupOpen && (
        <div className="border-t border-white/[0.06] px-3 py-2.5">
          <div className="relative space-y-2 pl-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-white/[0.08]">
            {traces.map((tr) => {
              const isOpen = expandedId === tr.call_id;
              const status = tr.guardrail_status || "info";
              const dotClass =
                status === "passed"
                  ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                  : status === "blocked"
                    ? "bg-rose-400 shadow-[0_0_8px_#fb7185]"
                    : status === "warning"
                      ? "bg-amber-400"
                      : status === "running"
                        ? "bg-[#FF5A1F] animate-pulse"
                        : "bg-sky-400";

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
                <div key={tr.call_id} className="relative">
                  <span
                    className={`absolute -left-[15px] top-2.5 h-2 w-2 rounded-full ${dotClass}`}
                  />
                  <div className="overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : tr.call_id)}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon
                          className={`h-3 w-3 shrink-0 ${
                            status === "passed"
                              ? "text-emerald-400"
                              : status === "blocked"
                                ? "text-rose-400"
                                : status === "warning"
                                  ? "text-amber-400"
                                  : status === "running"
                                    ? "animate-spin text-[#FF5A1F]"
                                    : "text-sky-400"
                          }`}
                        />
                        <span className="font-mono font-semibold text-zinc-100">
                          {tr.name}
                        </span>
                        {tr.summary && (
                          <span className="truncate text-zinc-400">{tr.summary}</span>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                        {tr.duration_ms !== undefined ? `${tr.duration_ms}ms` : "..."}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="space-y-2 border-t border-white/[0.06] bg-black/40 p-2.5 font-mono text-[10.5px]">
                        <div className="flex items-center justify-between">
                          <span className="text-[9.5px] uppercase tracking-wider text-zinc-500">
                            Arguments
                          </span>
                          <button
                            type="button"
                            onClick={() => copyPayload(tr.call_id, { args: tr.args, result: tr.raw_result })}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-white/10 hover:text-white"
                          >
                            {copiedId === tr.call_id ? (
                              <><Check className="h-2.5 w-2.5 text-emerald-400" /> Copied</>
                            ) : (
                              <><Copy className="h-2.5 w-2.5" /> Copy JSON</>
                            )}
                          </button>
                        </div>
                        <pre className="max-h-36 overflow-auto rounded-md bg-[#08080A] p-2 text-zinc-300">
                          {JSON.stringify(tr.args || {}, null, 2)}
                        </pre>
                        {tr.raw_result && (
                          <>
                            <div className="text-[9.5px] uppercase tracking-wider text-zinc-500">
                              MCP Response
                            </div>
                            <pre className="max-h-48 overflow-auto rounded-md bg-[#08080A] p-2 text-zinc-300">
                              {JSON.stringify(tr.raw_result, null, 2).slice(0, 2600)}
                            </pre>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
