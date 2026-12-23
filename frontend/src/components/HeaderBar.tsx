"use client";

import {
  Flame,
  MapPin,
  ShieldAlert,
  ShoppingBag,
  ClipboardList,
  UserCog,
  LogOut,
  Wallet,
  Cpu,
} from "lucide-react";
import type { HealthInfo, UserProfile } from "@/lib/types";

interface HeaderBarProps {
  user: UserProfile | null;
  health: HealthInfo | null;
  cartCount: number;
  onOpenProfile: () => void;
  onOpenOrders: () => void;
  onToggleCart: () => void;
  onLogout: () => void;
}

export function HeaderBar({
  user,
  health,
  cartCount,
  onOpenProfile,
  onOpenOrders,
  onToggleCart,
  onLogout,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0B0D12]/90 px-4 py-3 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/25">
          <Flame className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-extrabold tracking-tight text-white">
              Twiggy <span className="text-orange-400">Genie</span>
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300 sm:inline-flex">
              <Cpu className="h-2.5 w-2.5" /> MCP /mcp
            </span>
          </div>
          {health && (
            <p className="hidden text-[11px] text-zinc-400 sm:block">
              {health.restaurants} restaurants · {health.dishes.toLocaleString()} dishes ·{" "}
              <span className="font-mono text-zinc-300">{health.agent_mode}</span>
            </p>
          )}
        </div>
      </div>

      {user && (
        <div className="hidden items-center gap-1.5 lg:flex">
          <button
            onClick={onOpenProfile}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:bg-white/10"
          >
            <MapPin className="h-3 w-3 text-orange-400" />
            {user.city}
          </button>
          <button
            onClick={onOpenProfile}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${
              user.diet === "veg" || user.diet === "jain"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : user.diet === "eggetarian"
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            ● {user.diet}
          </button>
          {user.allergens.length > 0 && (
            <button
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-200 hover:bg-rose-500/20"
            >
              <ShieldAlert className="h-3 w-3" />
              No {user.allergens.join(", ")}
            </button>
          )}
          <button
            onClick={onOpenProfile}
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-mono text-xs text-amber-200"
          >
            <Wallet className="h-3 w-3" /> ₹{user.default_budget}
          </button>
        </div>
      )}

      {user && (
        <div className="flex items-center gap-1.5">
          <button
            onClick={onOpenOrders}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
          >
            <ClipboardList className="h-3.5 w-3.5 text-orange-400" />
            <span className="hidden sm:inline">Orders & Memory</span>
          </button>
          <button
            onClick={onOpenProfile}
            title="Edit Safety Profile"
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <UserCog className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleCart}
            className="relative inline-flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25 lg:hidden"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {cartCount}
          </button>
          <button
            onClick={onLogout}
            title="Sign out"
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}
    </header>
  );
}
