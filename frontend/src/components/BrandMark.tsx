"use client";

/** Bespoke geometric cloche-and-seal wordmark (zero flame/emoji clichés). */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#16211A] bg-[#1D4331] text-[#F4EFE6]">
        <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden="true">
          <circle cx="16" cy="7.5" r="1.75" fill="currentColor" />
          <path
            d="M6.5 21.5c0-5.8 4.25-10.5 9.5-10.5s9.5 4.7 9.5 10.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <line x1="4" y1="24.5" x2="28" y2="24.5" stroke="currentColor" strokeWidth="1.9" />
        </svg>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-[19px] font-bold tracking-[-0.03em] text-[#16211A]">
            Twiggy <em className="font-semibold italic text-[#1D4331]">Genie</em>
          </span>
          <span className="mt-0.5 font-mono text-[8.5px] font-medium uppercase tracking-[0.22em] text-[#5A6258]">
            DISPATCH · NO. 01
          </span>
        </div>
      )}
    </div>
  );
}
