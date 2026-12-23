"use client";

import { useEffect } from "react";
import { CheckCircle2, ShieldAlert, AlertTriangle, X } from "lucide-react";

export interface ToastNotice {
  id: number;
  kind: "success" | "blocked" | "warning";
  title: string;
  message?: string;
}

export function ToastBar({
  toast,
  onDismiss,
}: {
  toast: ToastNotice | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, toast.kind === "blocked" ? 5500 : 3200);
    return () => clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const styles =
    toast.kind === "success"
      ? "border-emerald-500/40 bg-[#0D1A13]/95 text-emerald-100"
      : toast.kind === "blocked"
        ? "border-rose-500/50 bg-[#1F0D12]/95 text-rose-100"
        : "border-amber-500/45 bg-[#1E170A]/95 text-amber-100";

  const Icon =
    toast.kind === "success"
      ? CheckCircle2
      : toast.kind === "blocked"
        ? ShieldAlert
        : AlertTriangle;

  return (
    <div className="pointer-events-none fixed bottom-20 left-1/2 z-[60] w-[92vw] max-w-md -translate-x-1/2 animate-fade-up">
      <div
        className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl ${styles}`}
      >
        <Icon className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold">{toast.title}</p>
          {toast.message && (
            <p className="mt-0.5 text-[11px] leading-relaxed opacity-85">
              {toast.message}
            </p>
          )}
        </div>
        <button
          onClick={onDismiss}
          className="rounded-lg p-1 opacity-60 transition hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
