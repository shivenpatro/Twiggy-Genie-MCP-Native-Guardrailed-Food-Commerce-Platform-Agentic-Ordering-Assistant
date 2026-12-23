"use client";

import { useState } from "react";
import { Menu, X, LogOut } from "lucide-react";
import type { AppView, HealthInfo, UserProfile } from "@/lib/types";
import { BrandMark } from "./BrandMark";

interface HeaderBarProps {
  activeView: AppView;
  user: UserProfile | null;
  health: HealthInfo | null;
  cartCount: number;
  cartTotal: number;
  onSelectView: (view: AppView) => void;
  onOpenProfile: () => void;
  onToggleCart: () => void;
  onLogout: () => void;
}

const TABS: { id: AppView; label: string; index: string }[] = [
  { id: "chat", label: "Dispatch", index: "01" },
  { id: "explore", label: "Index", index: "02" },
  { id: "orders", label: "Ledger", index: "03" },
  { id: "mcp", label: "Protocol", index: "04" },
];

export function HeaderBar({
  activeView,
  user,
  health,
  cartCount,
  onSelectView,
  onOpenProfile,
  onToggleCart,
  onLogout,
}: HeaderBarProps) {
  const [mobileMenu, setMobileMenu] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#16211A] bg-[#F4EFE6]/95 backdrop-blur-sm">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Bespoke Monogram Masthead */}
        <button
          onClick={() => onSelectView("chat")}
          className="text-left transition-opacity hover:opacity-80"
        >
          <BrandMark />
        </button>

        {/* Center: Clean Editorial Underlined Tabs */}
        <nav className="hidden h-full items-center gap-7 md:flex">
          {TABS.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectView(tab.id)}
                className={`relative flex h-full items-center gap-1.5 text-[13px] font-medium tracking-wide transition-colors ${
                  active ? "text-[#16211A] font-semibold" : "text-[#5A6258] hover:text-[#16211A]"
                }`}
              >
                <span className="font-mono text-[10px] text-[#B8472A]">{tab.index}</span>
                {tab.label}
                <span
                  className={`absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#1D4331] transition-transform duration-300 ease-out origin-left ${
                    active ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Right: Single-line typographic profile spec (NO rainbow pills) */}
        <div className="flex items-center gap-3">
          {user && (
            <button
              onClick={onOpenProfile}
              className="hidden items-center gap-2 border border-[#D5CBB9] bg-[#FFFDF9] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#16211A] transition hover:border-[#16211A] xl:flex"
              title="Edit diet, allergen & budget guardrails"
            >
              <span>{user.city}</span>
              <span className="text-[#D5CBB9]">/</span>
              <span className={user.diet === "veg" || user.diet === "jain" ? "text-[#1D4331] font-semibold" : "text-[#B8472A] font-semibold"}>
                {user.diet}
              </span>
              {user.allergens.length > 0 && (
                <>
                  <span className="text-[#D5CBB9]">/</span>
                  <span className="text-[#B8472A]">NO {user.allergens[0]}{user.allergens.length > 1 ? `+${user.allergens.length - 1}` : ""}</span>
                </>
              )}
              <span className="text-[#D5CBB9]">/</span>
              <span>₹{user.default_budget}</span>
            </button>
          )}

          {health && (
            <span className="hidden font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#5A6258] lg:inline">
              {health.agent_mode.replace("llm:", "")}
            </span>
          )}

          {user && (
            <button
              onClick={onLogout}
              title="Sign out"
              aria-label="Sign out"
              className="hidden p-1.5 text-[#5A6258] transition hover:text-[#B8472A] md:inline-flex"
            >
              <LogOut className="h-4 w-4 stroke-[1.5]" />
            </button>
          )}

          {user && (
            <button
              onClick={onToggleCart}
              className="inline-flex items-center gap-1.5 border border-[#16211A] bg-[#1D4331] px-3 py-1.5 font-mono text-[10.5px] font-medium uppercase tracking-wider text-[#F4EFE6] transition hover:bg-[#16211A] lg:hidden"
            >
              Ticket ({cartCount})
            </button>
          )}

          <button
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Toggle navigation"
            className="border border-[#16211A] p-1.5 text-[#16211A] md:hidden"
          >
            {mobileMenu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Sheet */}
      {mobileMenu && (
        <div className="border-t border-[#D5CBB9] bg-[#FAF7F2] px-4 py-3 md:hidden animate-ticket-slide">
          <div className="grid grid-cols-2 gap-2">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  onSelectView(tab.id);
                  setMobileMenu(false);
                }}
                className={`border px-3 py-2 text-left text-xs font-medium ${
                  activeView === tab.id
                    ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                    : "border-[#D5CBB9] bg-[#FFFDF9] text-[#16211A]"
                }`}
              >
                <span className="mr-1.5 font-mono text-[10px] opacity-70">{tab.index}</span>
                {tab.label}
              </button>
            ))}
          </div>
          {user && (
            <div className="mt-3 flex items-center justify-between border-t border-[#D5CBB9] pt-2.5 text-xs">
              <button onClick={() => { onOpenProfile(); setMobileMenu(false); }} className="font-mono uppercase tracking-wider text-[#16211A] underline underline-offset-4">
                {user.city} · {user.diet} · ₹{user.default_budget}
              </button>
              <button onClick={onLogout} className="font-mono text-[10px] uppercase text-[#B8472A]">
                Sign out
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
