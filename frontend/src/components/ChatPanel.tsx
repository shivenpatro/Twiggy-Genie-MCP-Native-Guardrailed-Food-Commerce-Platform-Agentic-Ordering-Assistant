"use client";

import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Flame, ShieldCheck, User } from "lucide-react";
import type { ChatMessageItem } from "@/lib/types";
import { ToolCallTrace } from "./ToolCallTrace";
import { LiveOrderCard } from "./LiveOrderCard";

interface ChatPanelProps {
  messages: ChatMessageItem[];
  onQuickReply: (text: string) => void;
  welcomeSlot?: React.ReactNode;
}

export function ChatPanel({ messages, onQuickReply, welcomeSlot }: ChatPanelProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      <div className="mx-auto max-w-4xl space-y-5">
        {messages.length === 0 && (
          <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#141824]/90 to-[#0E1118]/90 p-6 sm:p-8">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/25">
              <Flame className="h-6 w-6 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Order safely in plain English, Hinglish, or voice.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              Every message runs through Twiggy&apos;s{" "}
              <span className="font-mono text-orange-300">/mcp</span> Streamable HTTP server with
              zero-trust allergen &amp; diet blocking, prompt-injection sanitization, SHA-256
              confirmation binding, and live order tracking.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-emerald-300">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1">
                <ShieldCheck className="h-3 w-3" /> Allergen &amp; Diet Traps Blocked
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-amber-200">
                ₹2,000 Double-Confirmation Gate
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-sky-200">
                Prompt-Injection Sanitizer
              </span>
            </div>
            {welcomeSlot && <div className="mt-6">{welcomeSlot}</div>}
          </div>
        )}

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
              className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
            >
              {!isUser && (
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow">
                  <Flame className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[82%] ${
                  isUser
                    ? "bg-orange-500 text-white shadow-lg shadow-orange-500/20"
                    : "border border-white/10 bg-[#121620] text-zinc-100"
                }`}
              >
                {!isUser && msg.tool_traces && msg.tool_traces.length > 0 && (
                  <ToolCallTrace traces={msg.tool_traces} />
                )}

                <div
                  className={`prose prose-sm max-w-none break-words ${
                    isUser ? "prose-invert text-white" : "prose-invert text-zinc-100"
                  } prose-headings:text-white prose-headings:font-bold prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-0.5 prose-strong:text-orange-200`}
                >
                  {msg.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  ) : msg.streaming ? (
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                      Thinking via MCP<span className="animate-pulse">...</span>
                    </span>
                  ) : null}
                  {msg.streaming && msg.content && (
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-orange-400 align-middle" />
                  )}
                </div>

                {showsPreviewCta && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() =>
                        onQuickReply(
                          isHighValuePrompt
                            ? "Yes, confirm this order over ₹2000"
                            : "Yes, confirm and place the order"
                        )
                      }
                      className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-400"
                    >
                      {isHighValuePrompt ? "Confirm >₹2,000 Order" : "Confirm & Place Order"}
                    </button>
                    <button
                      onClick={() => onQuickReply("Cancel this preview")}
                      className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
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

              {isUser && (
                <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-zinc-200">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
