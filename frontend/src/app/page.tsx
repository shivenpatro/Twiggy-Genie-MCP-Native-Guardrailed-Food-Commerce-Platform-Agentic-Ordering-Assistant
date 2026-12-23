"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchHealth,
  getCartApi,
  getPreferencesApi,
  getProfileApi,
  getStoredToken,
  getSuggestionsApi,
  setStoredToken,
  streamChatApi,
} from "@/lib/api";
import type {
  CartState,
  ChatMessageItem,
  HealthInfo,
  OrderData,
  PreferenceSummary,
  SuggestionContext,
  ToolTrace,
  UserProfile,
} from "@/lib/types";
import { speakText, stopSpeaking, type VoiceLang } from "@/lib/voice";
import { AuthModal } from "@/components/AuthModal";
import { HeaderBar } from "@/components/HeaderBar";
import { SuggestionChips } from "@/components/SuggestionChips";
import { ChatPanel } from "@/components/ChatPanel";
import { ChatComposer } from "@/components/ChatComposer";
import { CartSidebar } from "@/components/CartSidebar";
import { OrdersDrawer } from "@/components/OrdersDrawer";
import { GroupOrderModal } from "@/components/GroupOrderModal";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [preferences, setPreferences] = useState<PreferenceSummary | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionContext | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"auth" | "profile">("auth");
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("en-IN");
  const abortRef = useRef<AbortController | null>(null);

  const hydrateUserData = useCallback(async () => {
    const [cartRes, prefRes, sugRes] = await Promise.allSettled([
      getCartApi(),
      getPreferencesApi(),
      getSuggestionsApi(),
    ]);
    if (cartRes.status === "fulfilled") setCart(cartRes.value.cart);
    if (prefRes.status === "fulfilled") setPreferences(prefRes.value.preferences);
    if (sugRes.status === "fulfilled") setSuggestions(sugRes.value.context);
  }, []);

  useEffect(() => {
    fetchHealth().then(setHealth).catch(() => {});
    const token = getStoredToken();
    if (!token) {
      setAuthModalMode("auth");
      setAuthModalOpen(true);
      return;
    }
    getProfileApi(token)
      .then((profile) => {
        setUser(profile);
        hydrateUserData();
      })
      .catch(() => {
        setStoredToken(null);
        setAuthModalMode("auth");
        setAuthModalOpen(true);
      });
  }, [hydrateUserData]);

  const handleAuthenticated = (token: string, profile: UserProfile) => {
    setStoredToken(token);
    setUser(profile);
    setMessages([]);
    setThreadId(null);
    hydrateUserData();
  };

  const handleProfileUpdated = (profile: UserProfile) => {
    setUser(profile);
    hydrateUserData();
  };

  const handleLogout = () => {
    stopSpeaking();
    setStoredToken(null);
    setUser(null);
    setCart(null);
    setPreferences(null);
    setSuggestions(null);
    setMessages([]);
    setThreadId(null);
    setAuthModalMode("auth");
    setAuthModalOpen(true);
  };

  const handleSendMessage = async (text: string) => {
    if (!user || streaming) return;
    stopSpeaking();

    const userMsgId = `u_${Date.now()}`;
    const assistantMsgId = `a_${Date.now() + 1}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: text, tool_traces: [] },
      {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        tool_traces: [],
        streaming: true,
      },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulatedText = "";

    try {
      await streamChatApi(
        {
          thread_id: threadId,
          message: text,
          language_hint: voiceLang === "hi-IN" ? "hinglish" : "en",
        },
        (evName, data) => {
          if (evName === "thread" && typeof data.thread_id === "string") {
            setThreadId(data.thread_id);
          } else if (evName === "tool_start") {
            const newTrace: ToolTrace = {
              call_id: String(data.call_id || Math.random()),
              name: String(data.name || "tool"),
              args: (data.args as Record<string, unknown>) || {},
              guardrail_status: "running",
            };
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, tool_traces: [...m.tool_traces, newTrace] }
                  : m
              )
            );
          } else if (evName === "tool_end") {
            const doneTrace = data as unknown as ToolTrace;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      tool_traces: m.tool_traces.map((t) =>
                        t.call_id === doneTrace.call_id ? doneTrace : t
                      ),
                    }
                  : m
              )
            );
          } else if (evName === "cart_updated" && data.cart) {
            setCart(data.cart as CartState);
          } else if (evName === "order_created" && data.order) {
            const orderObj = data.order as OrderData;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, order_id: orderObj.order_id, order_snapshot: orderObj }
                  : m
              )
            );
            hydrateUserData();
          } else if (evName === "token" && typeof data.delta === "string") {
            accumulatedText += data.delta;
            const snapshot = accumulatedText;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: snapshot } : m
              )
            );
          } else if (evName === "done") {
            const mode = typeof data.agent_mode === "string" ? data.agent_mode : undefined;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, streaming: false, agent_mode: mode } : m
              )
            );
            if (ttsEnabled && accumulatedText) speakText(accumulatedText, voiceLang);
          } else if (evName === "error") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      streaming: false,
                      content: `Error: ${String(data.message || "Something went wrong")}`,
                    }
                  : m
              )
            );
          }
        },
        controller.signal
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach Genie backend";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, streaming: false, content: `Error: ${msg}` } : m
        )
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
      // Ensure cart & memory always reflect backend ground truth
      getCartApi().then((r) => setCart(r.cart)).catch(() => {});
    }
  };

  const handleOrderPlacedFromSidebar = (order: OrderData) => {
    setCart((prev) =>
      prev ? { ...prev, empty: true, items: [], item_count: 0, total_inr: 0, subtotal_inr: 0, gst_inr: 0, delivery_fee_inr: 0 } : null
    );
    setMessages((prev) => [
      ...prev,
      {
        id: `ord_${Date.now()}`,
        role: "assistant",
        content: `Order **${order.order_id}** confirmed from **${order.restaurant_name}** for **₹${order.total_inr}** (ETA ~${order.eta_minutes} min). Tracking live below!`,
        tool_traces: [],
        order_id: order.order_id,
        order_snapshot: order,
      },
    ]);
    hydrateUserData();
    setMobileCartOpen(false);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <HeaderBar
        user={user}
        health={health}
        cartCount={cart?.item_count || 0}
        onOpenProfile={() => {
          setAuthModalMode("profile");
          setAuthModalOpen(true);
        }}
        onOpenOrders={() => setOrdersOpen(true)}
        onToggleCart={() => setMobileCartOpen((v) => !v)}
        onLogout={handleLogout}
      />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <section className="flex min-w-0 flex-1 flex-col">
          {messages.length > 0 && (suggestions || preferences?.quick_reorder_prompt) && (
            <div className="border-b border-white/5 bg-[#0B0D12]/60 px-4 py-2.5">
              <div className="mx-auto max-w-4xl">
                <SuggestionChips
                  context={suggestions}
                  preferences={preferences}
                  onSelectPrompt={handleSendMessage}
                />
              </div>
            </div>
          )}

          <ChatPanel
            messages={messages}
            onQuickReply={handleSendMessage}
            welcomeSlot={
              <SuggestionChips
                context={suggestions}
                preferences={preferences}
                onSelectPrompt={handleSendMessage}
              />
            }
          />

          <ChatComposer
            disabled={!user || streaming}
            ttsEnabled={ttsEnabled}
            voiceLang={voiceLang}
            onToggleTts={() => {
              if (ttsEnabled) stopSpeaking();
              setTtsEnabled((v) => !v);
            }}
            onChangeLang={setVoiceLang}
            onSend={handleSendMessage}
          />
        </section>

        <CartSidebar
          cart={cart}
          mobileOpen={mobileCartOpen}
          onCloseMobile={() => setMobileCartOpen(false)}
          onCartUpdated={setCart}
          onOrderPlaced={handleOrderPlacedFromSidebar}
          onOpenGroupOrder={() => setGroupOpen(true)}
        />
      </main>

      <AuthModal
        open={authModalOpen}
        mode={authModalMode}
        currentUser={user}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onProfileUpdated={handleProfileUpdated}
      />

      <OrdersDrawer
        open={ordersOpen}
        preferences={preferences}
        onClose={() => setOrdersOpen(false)}
        onReorder={handleSendMessage}
      />

      <GroupOrderModal
        open={groupOpen}
        restaurantId={cart?.restaurant?.id}
        onClose={() => setGroupOpen(false)}
        onMerged={(updatedCart) => setCart(updatedCart)}
      />
    </div>
  );
}
