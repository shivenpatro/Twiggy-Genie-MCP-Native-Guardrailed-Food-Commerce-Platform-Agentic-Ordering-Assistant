"use client";

import {
  Menu,
  ShoppingBag,
  ShieldAlert,
  MapPin,
  Wallet,
  Cpu,
  Flame,
} from "lucide-react";
import type { AppView, HealthInfo, UserProfile } from "@/lib/types";

interface HeaderBarProps {
  activeView: AppView;
  user: UserProfile | null;
  health: HealthInfo | null;
  cartCount: number;
  cartTotal: number;
  onOpenMobileNav: () => void;
  onOpenProfile: () => void;
  onToggleCart: () => void;
}

const VIEW_TITLES: Record<AppView, { title: string; subtitle: string }> = {
  chat: {
    title: "Genie AI Concierge",
    subtitle: "Natural language · Hinglish · Voice · Zero-trust /mcp",
  },
  explore: {
    title: "Explore Restaurants",
    subtitle: "Live safety-tagged catalogue across 120 restaurants & 3,000 dishes",
  },
  orders: {
    title: "Orders & Preference Memory",
    subtitle: "Real-time SSE lifecycle tracker & learned taste profile",
  },
  mcp: {
    title: "MCP Connect & Guardrail Lab",
    subtitle: "Remote Streamable HTTP /mcp client configs & safety audit",
  },
};

export function HeaderBar({
  activeView,
  user,
  health,
  cartCount,
  cartTotal,
  onOpenMobileNav,
  onOpenProfile,
  onToggleCart,
}: HeaderBarProps) {
  const meta = VIEW_TITLES[activeView];

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/[0.07] surface-glass px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onOpenMobileNav}
          aria-label="Open menu"
          className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 hover:bg-white/10 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF5A1F] to-amber-500 lg:hidden">
          <Flame className="h-4 w-4 text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-sm font-bold tracking-tight text-white sm:text-base">
            {meta.title}
          </h1>
          <p className="hidden truncate text-[11px] text-zinc-500 sm:block">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {user && (
          <div className="hidden items-center gap-1.5 xl:flex">
            <button
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white/20"
            >
              <MapPin className="h-3 w-3 text-[#FF5A1F]" />
              {user.city}
            </button>
            {user.allergens.length > 0 && (
              <button
                onClick={onOpenProfile}
                className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-200 transition hover:bg-rose-500/20"
              >
                <ShieldAlert className="h-3 w-3" />
                No {user.allergens.slice(0, 2).join(", ")}
                {user.allergens.length > 2 ? ` +${user.allergens.length - 2}` : ""}
              </button>
            )}
            <button
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-200 transition hover:bg-amber-500/20"
            >
              <Wallet className="h-3 w-3" /> ₹{user.default_budget}
            </button>
          </div>
        )}

        {health && (
          <span
            title={`Active providers: ${health.configured_providers.join(", ") || "deterministic"}`}
            className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-medium text-emerald-300 md:inline-flex"
          >
            <Cpu className="h-3 w-3" />
            {health.agent_mode}
          </span>
        )}

        {user && (
          <button
            onClick={onToggleCart}
            className="inline-flex items-center gap-2 rounded-xl border border-[#FF5A1F]/40 bg-[#FF5A1F]/15 px-3 py-1.5 text-xs font-semibold text-orange-100 transition hover:bg-[#FF5A1F]/25 lg:hidden"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[#FF5A1F]" />
            <span>{cartCount}</span>
            {cartTotal > 0 && <span className="font-mono text-[11px]">· ₹{cartTotal}</span>}
          </button>
        )}
      </div>
    </header>
  );
}
