"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export interface ToastNotice {
  id: number;
  kind: "success" | "blocked" | "warning";
  title: string;
  message?: string;
}

/** Editorial ink-stamped dispatch slip notification. */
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

  const badgeClass =
    toast.kind === "success"
      ? "bg-[#1D4331] text-[#F4EFE6]"
      : toast.kind === "blocked"
        ? "bg-[#B8472A] text-[#FFFDF9]"
        : "bg-[#9F7014] text-[#FFFDF9]";

  const badgeText =
    toast.kind === "success" ? "ADDED" : toast.kind === "blocked" ? "BLOCKED" : "NOTICE";

  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] w-[92vw] max-w-md -translate-x-1/2 animate-ticket-slide">
      <div className="pointer-events-auto flex items-start gap-3 border border-[#16211A] bg-[#FFFDF9] px-4 py-3 shadow-[5px_5px_0px_#16211A]">
        <span
          className={`mt-0.5 shrink-0 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.18em] ${badgeClass}`}
        >
          {badgeText}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] font-semibold text-[#16211A]">{toast.title}</p>
          {toast.message && (
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#5A6258]">
              {toast.message}
            </p>
          )}
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-0.5 text-[#5A6258] transition hover:text-[#16211A]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
