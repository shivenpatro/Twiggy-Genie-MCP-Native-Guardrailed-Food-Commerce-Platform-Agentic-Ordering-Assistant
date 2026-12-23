"use client";

/** Print-edition Indian FSSAI square-and-dot mark — crisp, minimal, zero emoji. */
export function DietMark({
  vegType,
  jainFriendly = false,
  showLabel = false,
}: {
  vegType: string;
  jainFriendly?: boolean;
  showLabel?: boolean;
}) {
  const norm = (vegType || "veg").toLowerCase();
  const isVeg = norm === "veg";
  const isEgg = norm === "egg" || norm === "eggetarian";
  const borderColor = isVeg ? "border-[#1D4331]" : isEgg ? "border-[#9F7014]" : "border-[#B8472A]";
  const dotColor = isVeg ? "bg-[#1D4331]" : isEgg ? "bg-[#9F7014]" : "bg-[#B8472A]";
  const label = isVeg ? (jainFriendly ? "Jain" : "Veg") : isEgg ? "Egg" : "Non-Veg";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        title={label}
        className={`inline-flex h-3 w-3 shrink-0 items-center justify-center border ${borderColor}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
      </span>
      {showLabel && (
        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[#16211A]">
          {label}
        </span>
      )}
      {jainFriendly && !showLabel && (
        <span className="border border-[#1D4331]/40 bg-[#E6EEE9] px-1 py-px font-mono text-[8.5px] font-semibold uppercase tracking-widest text-[#1D4331]">
          Jain
        </span>
      )}
    </span>
  );
}

/** Architectural 5-bar spice intensity gauge (zero flame emojis). */
export function SpiceMeter({ level }: { level: number }) {
  const safe = Math.max(0, Math.min(5, Math.round(level || 0)));
  if (safe === 0) {
    return (
      <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
        Mild
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-end gap-[2px]"
      title={`Heat index ${safe}/5`}
      aria-label={`Spice ${safe} of 5`}
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <span
          key={i}
          className={`w-[3px] ${
            i === 0 ? "h-1.5" : i === 1 ? "h-2" : i === 2 ? "h-2.5" : i === 3 ? "h-3" : "h-3.5"
          } ${
            i < safe
              ? safe >= 4
                ? "bg-[#B8472A]"
                : "bg-[#16211A]"
              : "bg-[#D5CBB9]"
          }`}
        />
      ))}
    </span>
  );
}
