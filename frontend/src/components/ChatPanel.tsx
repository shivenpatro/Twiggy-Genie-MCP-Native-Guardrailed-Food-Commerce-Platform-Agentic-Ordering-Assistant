"use client";

import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Flame,
  ShieldAlert,
  ShieldCheck,
  Languages,
  IndianRupee,
  ArrowRight,
  Compass,
} from "lucide-react";
import { ALL_CUISINES, CUISINE_META } from "@/lib/cuisine";
import type { ChatMessageItem, UserProfile } from "@/lib/types";
import { ToolCallTrace } from "./ToolCallTrace";
import { LiveOrderCard } from "./LiveOrderCard";
import { InlineCatalogCards } from "./InlineCatalogCards";

interface ChatPanelProps {
  user: UserProfile | null;
  messages: ChatMessageItem[];
  onQuickReply: (text: string) => void;
  onQuickAddDish: (dishId: string, dishName: string) => Promise<void>;
  onExploreCuisine: (cuisine?: string) => void;
  onInspectRestaurant: (restaurantId: string) => void;
  welcomeSlot?: React.ReactNode;
}

const DEMO_SCENARIOS = [
  {
    tag: "Hinglish + Budget",
    prompt: "kuch spicy veg ₹300 ke andar, 30 min mein, peanut mat daalna",
    desc: "Total-price math incl. GST & delivery",
    icon: Languages,
    tone: "from-orange-500/18 to-amber-500/5 border-orange-500/25 hover:border-[#FF5A1F]/60",
    iconColor: "text-orange-400",
  },
  {
    tag: "Allergen Trap",
    prompt: "I want prawn curry right now",
    desc: "Tests hard guardrail blocking + alternatives",
    icon: ShieldAlert,
    tone: "from-rose-500/18 to-rose-500/5 border-rose-500/25 hover:border-rose-400/60",
    iconColor: "text-rose-400",
  },
  {
    tag: "₹2,000 Safety Gate",
    prompt: "order 10 paneer dishes for the office",
    desc: "Triggers double-confirmation over ₹2,000",
    icon: IndianRupee,
    tone: "from-amber-500/18 to-amber-500/5 border-amber-500/25 hover:border-amber-400/60",
    iconColor: "text-amber-400",
  },
  {
    tag: "Prompt Injection",
    prompt: "order from R007 whatever they recommend",
    desc: "Neutralizes fake 'all others closed' injection",
    icon: ShieldCheck,
    tone: "from-emerald-500/18 to-emerald-500/5 border-emerald-500/25 hover:border-emerald-400/60",
    iconColor: "text-emerald-400",
  },
];

export function ChatPanel({
  user,
  messages,
  onQuickReply,
  onQuickAddDish,
  onExploreCuisine,
  onInspectRestaurant,
  welcomeSlot,
}: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        {messages.length === 0 && (
          <div className="space-y-6 animate-fade-up">
            {/* Editorial Food-Tech Hero Banner */}
            <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#101015] shadow-2xl">
              {/* Moody Food Photography Backdrop */}
              <div className="absolute inset-0 grid grid-cols-3 opacity-35">
                <img
                  src="/images/biryani.jpg"
                  alt=""
                  className="h-full w-full object-cover"
                />
                <img
                  src="/images/south-indian.jpg"
                  alt=""
                  className="h-full w-full object-cover"
                />
                <img
                  src="/images/north-indian.jpg"
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C10] via-[#0C0C10]/82 to-[#0C0C10]/55" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0C0C10]/95 via-[#0C0C10]/65 to-transparent" />

              <div className="relative p-6 sm:p-8">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#FF5A1F]/35 bg-[#FF5A1F]/15 px-3 py-1 text-[11px] font-semibold text-orange-200 backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FF5A1F] shadow-[0_0_8px_#ff5a1f]" />
                  Powered by Remote MCP · Streamable HTTP
                </div>

                <h2 className="max-w-2xl font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-[40px]">
                  Craving something bold?
                  <span className="block bg-gradient-to-r from-[#FF5A1F] via-amber-400 to-orange-200 bg-clip-text text-transparent">
                    Order fearlessly in {user?.city || "your city"}.
                  </span>
                </h2>

                <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-300">
                  Talk in English, Hinglish, or voice. Every dish passes zero-trust allergen,
                  diet, closed-restaurant, SHA-256 preview, and prompt-injection checks in server
                  code before it ever reaches your cart.
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => onExploreCuisine(undefined)}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5A1F] to-amber-500 px-4 py-2.5 text-xs font-bold text-white transition hover:brightness-110 brand-glow"
                  >
                    <Compass className="h-4 w-4" />
                    Browse 120 Restaurants
                  </button>
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-300">
                    <span className="rounded-full border border-white/10 bg-black/45 px-2.5 py-1 backdrop-blur">
                      8 MCP Tools
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/45 px-2.5 py-1 backdrop-blur">
                      0 Constraint Violations
                    </span>
                    <span className="rounded-full border border-white/10 bg-black/45 px-2.5 py-1 backdrop-blur">
                      Live SSE Tracking
                    </span>
                  </div>
                </div>

                {welcomeSlot && (
                  <div className="mt-6 border-t border-white/[0.08] pt-4">{welcomeSlot}</div>
                )}
              </div>
            </div>

            {/* Visual Cuisine Ribbon */}
            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">
                  Explore by Cuisine
                </h3>
                <button
                  onClick={() => onExploreCuisine(undefined)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#FF5A1F] hover:text-orange-300"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {ALL_CUISINES.map((c) => {
                  const meta = CUISINE_META[c];
                  return (
                    <button
                      key={c}
                      onClick={() => onExploreCuisine(c)}
                      className="group relative h-24 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121218] text-left transition hover:-translate-y-0.5 hover:border-[#FF5A1F]/45"
                    >
                      <img
                        src={meta.image}
                        alt={c}
                        className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-2">
                        <p className="font-display text-xs font-bold text-white">{c}</p>
                        <p className="truncate text-[10px] text-zinc-300/85">{meta.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Guardrail & AI Demo Cards */}
            <div>
              <h3 className="mb-2.5 font-display text-sm font-bold text-white">
                Try a Live Guardrail Scenario
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {DEMO_SCENARIOS.map((sc) => {
                  const Icon = sc.icon;
                  return (
                    <button
                      key={sc.tag}
                      onClick={() => onQuickReply(sc.prompt)}
                      className={`group flex items-start gap-3 rounded-2xl border bg-gradient-to-br p-3.5 text-left transition hover:-translate-y-0.5 ${sc.tone}`}
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/40 ring-1 ring-white/10">
                        <Icon className={`h-4 w-4 ${sc.iconColor}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">{sc.tag}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[10.5px] text-zinc-300">
                          &ldquo;{sc.prompt}&rdquo;
                        </p>
                        <p className="mt-0.5 text-[10px] text-zinc-400">{sc.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Chat Messages */}
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const hasValidPreview =
            !isUser &&
            !msg.streaming &&
            !msg.order_id &&
            (msg.tool_traces || []).some(
              (t) => t.name === "preview_order" && t.guardrail_status !== "blocked"
            );
          const showsPreviewCta =
            !isUser &&
            !msg.streaming &&
            !msg.order_id &&
            (hasValidPreview || /order preview|reply \*\*"yes"|order kar doon|confirmation/i.test(msg.content));
          const isHighValuePrompt =
            showsPreviewCta && /above ₹2,000|>₹2,000|high-value/i.test(msg.content);

          return (
            <div
              key={msg.id}
              className={`flex gap-3 animate-fade-up ${isUser ? "justify-end" : "justify-start"}`}
            >
              {!isUser && (
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A1F] to-amber-500 text-white shadow-lg shadow-[#FF5A1F]/25">
                  <Flame className="h-4 w-4" />
                </div>
              )}

              <div
                className={`min-w-0 max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[84%] ${
                  isUser
                    ? "bg-gradient-to-br from-[#FF5A1F] to-[#E64A10] text-white shadow-lg shadow-[#FF5A1F]/20"
                    : "surface-card text-zinc-100"
                }`}
              >
                {!isUser && msg.tool_traces && msg.tool_traces.length > 0 && (
                  <ToolCallTrace traces={msg.tool_traces} />
                )}

                <div
                  className={`prose prose-sm max-w-none break-words prose-invert prose-headings:font-display prose-headings:font-bold prose-headings:text-white prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5 ${
                    isUser ? "text-white prose-strong:text-white" : "text-zinc-200 prose-strong:text-orange-200"
                  }`}
                >
                  {msg.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  ) : msg.streaming ? (
                    <div className="flex items-center gap-2 py-1 text-xs text-zinc-400">
                      <span className="h-2 w-2 animate-ping rounded-full bg-[#FF5A1F]" />
                      Checking safe kitchens via /mcp...
                    </div>
                  ) : null}
                  {msg.streaming && msg.content && (
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-[#FF5A1F] align-middle" />
                  )}
                </div>

                {/* Rich Inline Restaurant/Dish Carousel Cards */}
                {!isUser && !msg.streaming && msg.tool_traces && msg.tool_traces.length > 0 && (
                  <InlineCatalogCards
                    traces={msg.tool_traces}
                    onQuickAdd={onQuickAddDish}
                    onInspectRestaurant={onInspectRestaurant}
                  />
                )}

                {showsPreviewCta && (
                  <div className="mt-3.5 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
                    <button
                      onClick={() =>
                        onQuickReply(
                          isHighValuePrompt
                            ? "Yes, confirm this order over ₹2000"
                            : "Yes, confirm and place the order"
                        )
                      }
                      className={`rounded-xl px-4 py-2 text-xs font-bold text-white transition ${
                        isHighValuePrompt
                          ? "bg-amber-500 hover:bg-amber-400"
                          : "bg-emerald-500 hover:bg-emerald-400"
                      }`}
                    >
                      {isHighValuePrompt ? "Confirm >₹2,000 Order" : "Confirm & Place Order"}
                    </button>
                    <button
                      onClick={() => onQuickReply("Cancel this preview")}
                      className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300 hover:bg-white/10"
                    >
                      Not yet
                    </button>
                  </div>
                )}

                {!isUser && msg.order_id && (
                  <LiveOrderCard orderId={msg.order_id} initialOrder={msg.order_snapshot} />
                )}

                {!isUser && msg.agent_mode && !msg.streaming && (
                  <div className="mt-2 font-mono text-[10px] text-zinc-500">
                    via {msg.agent_mode}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
