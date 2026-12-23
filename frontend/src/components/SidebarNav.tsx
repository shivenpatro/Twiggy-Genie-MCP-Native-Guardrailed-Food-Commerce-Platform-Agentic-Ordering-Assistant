"use client";

import {
  Flame,
  Sparkles,
  Store,
  ClipboardList,
  ShieldCheck,
  MessageSquarePlus,
  MessageSquare,
  LogOut,
  X,
  MapPin,
} from "lucide-react";
import type { AppView, ChatThreadSummary, HealthInfo, UserProfile } from "@/lib/types";
import { DietMark } from "./DietMark";

interface SidebarNavProps {
  activeView: AppView;
  user: UserProfile | null;
  health: HealthInfo | null;
  threads: ChatThreadSummary[];
  activeThreadId: string | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectView: (view: AppView) => void;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; desc: string; icon: typeof Sparkles }[] = [
  { id: "chat", label: "Genie AI", desc: "Stream & order", icon: Sparkles },
  { id: "explore", label: "Explore Menu", desc: "120 restaurants", icon: Store },
  { id: "orders", label: "Orders & Memory", desc: "Live tracking", icon: ClipboardList },
  { id: "mcp", label: "MCP & Guardrails", desc: "Connect & test", icon: ShieldCheck },
];

export function SidebarNav({
  activeView,
  user,
  health,
  threads,
  activeThreadId,
  mobileOpen,
  onCloseMobile,
  onSelectView,
  onNewChat,
  onSelectThread,
  onOpenProfile,
  onLogout,
}: SidebarNavProps) {
  const initials = (user?.name || "TG")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const content = (
    <div className="flex h-full flex-col bg-[#0B0B0F] text-zinc-100">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 py-4">
        <button
          onClick={() => {
            onSelectView("chat");
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A1F] to-amber-500 brand-glow">
            <Flame className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-display text-[17px] font-extrabold leading-none tracking-tight text-white">
              Twiggy <span className="text-[#FF5A1F]">Genie</span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-wider text-zinc-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              {health ? `${health.mcp_endpoint} · ${health.database}` : "connecting"}
            </div>
          </div>
        </button>
        <button
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* New Chat CTA */}
      <div className="px-3 pb-3">
        <button
          onClick={() => {
            onNewChat();
            onSelectView("chat");
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white transition hover:border-[#FF5A1F]/40 hover:bg-[#FF5A1F]/12 hover:text-orange-100"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-[#FF5A1F]" />
          New Order Chat
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="space-y-1 px-3">
        <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                active
                  ? "bg-gradient-to-r from-[#FF5A1F]/20 to-amber-500/5 text-white ring-1 ring-[#FF5A1F]/35"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100"
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                  active
                    ? "bg-[#FF5A1F] text-white shadow-lg shadow-[#FF5A1F]/30"
                    : "bg-white/[0.05] text-zinc-400 group-hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{item.label}</div>
                <div className="truncate text-[10px] text-zinc-500">{item.desc}</div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Persisted Chat Threads */}
      <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3">
        <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
          Recent Chats
        </p>
        {threads.length === 0 ? (
          <p className="px-2 text-[11px] leading-relaxed text-zinc-600">
            Your ordering conversations appear here automatically.
          </p>
        ) : (
          <div className="space-y-0.5">
            {threads.slice(0, 12).map((t) => {
              const selected = activeView === "chat" && activeThreadId === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    onSelectThread(t.id);
                    onSelectView("chat");
                    onCloseMobile();
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] transition ${
                    selected
                      ? "bg-white/[0.08] font-medium text-white"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  <MessageSquare className="h-3 w-3 shrink-0 text-zinc-500" />
                  <span className="truncate">{t.title}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom User Safety Profile Card */}
      {user && (
        <div className="border-t border-white/[0.07] p-3">
          <div className="rounded-xl border border-white/[0.08] bg-[#131319] p-2.5">
            <div className="flex items-center gap-2.5">
              <button
                onClick={onOpenProfile}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-zinc-700 to-zinc-800 text-xs font-bold text-white ring-1 ring-white/15 hover:ring-[#FF5A1F]/50"
              >
                {initials}
              </button>
              <button onClick={onOpenProfile} className="min-w-0 flex-1 text-left">
                <p className="truncate text-xs font-semibold text-white">{user.name}</p>
                <p className="flex items-center gap-1 truncate text-[10px] text-zinc-400">
                  <MapPin className="h-2.5 w-2.5 text-[#FF5A1F]" /> {user.city} · ₹{user.default_budget}
                </p>
              </button>
              <button
                onClick={onLogout}
                title="Sign out"
                className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2">
              <DietMark
                vegType={user.diet === "nonveg" ? "nonveg" : user.diet === "eggetarian" ? "egg" : "veg"}
                jainFriendly={user.diet === "jain"}
                showLabel
              />
              {user.allergens.length > 0 && (
                <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-200">
                  No {user.allergens.join(", ")}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.07] lg:block">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-sm lg:hidden">
          <div className="h-full w-72 border-r border-white/10 shadow-2xl">{content}</div>
          <div className="flex-1" onClick={onCloseMobile} />
        </div>
      )}
    </>
  );
}
