"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addCartItemApi,
  fetchHealth,
  getCartApi,
  getPreferencesApi,
  getProfileApi,
  getStoredToken,
  getSuggestionsApi,
  getThreadApi,
  listThreadsApi,
  setStoredToken,
  streamChatApi,
} from "@/lib/api";
import type {
  AppView,
  CartState,
  ChatMessageItem,
  ChatThreadSummary,
  HealthInfo,
  OrderData,
  PreferenceSummary,
  SuggestionContext,
  ToolTrace,
  UserProfile,
} from "@/lib/types";
import { speakText, stopSpeaking, type VoiceLang } from "@/lib/voice";
import { SidebarNav } from "@/components/SidebarNav";
import { HeaderBar } from "@/components/HeaderBar";
import { SuggestionChips } from "@/components/SuggestionChips";
import { ChatPanel } from "@/components/ChatPanel";
import { ChatComposer } from "@/components/ChatComposer";
import { ExploreView } from "@/components/ExploreView";
import { OrdersView } from "@/components/OrdersView";
import { McpLabView } from "@/components/McpLabView";
import { CartSidebar } from "@/components/CartSidebar";
import { AuthModal } from "@/components/AuthModal";
import { GroupOrderModal } from "@/components/GroupOrderModal";
import { ToastBar, type ToastNotice } from "@/components/ToastBar";

export default function HomePage() {
  const [activeView, setActiveView] = useState<AppView>("chat");
  const [exploreCuisine, setExploreCuisine] = useState<string | undefined>(undefined);
  const [exploreRestaurantId, setExploreRestaurantId] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [cart, setCart] = useState<CartState | null>(null);
  const [preferences, setPreferences] = useState<PreferenceSummary | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestionContext | null>(null);
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"auth" | "profile">("auth");
  const [groupOpen, setGroupOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>("en-IN");
  const abortRef = useRef<AbortController | null>(null);

  const pushToast = useCallback((t: Omit<ToastNotice, "id">) => {
    setToast({ ...t, id: Date.now() });
  }, []);

  const hydrateUserData = useCallback(async () => {
    const [cartRes, prefRes, sugRes, thrRes] = await Promise.allSettled([
      getCartApi(),
      getPreferencesApi(),
      getSuggestionsApi(),
      listThreadsApi(),
    ]);
    if (cartRes.status === "fulfilled") setCart(cartRes.value.cart);
    if (prefRes.status === "fulfilled") setPreferences(prefRes.value.preferences);
    if (sugRes.status === "fulfilled") setSuggestions(sugRes.value.context);
    if (thrRes.status === "fulfilled") setThreads(thrRes.value.threads || []);
  }, []);

  useEffect(() => {
    if (activeView === "mcp") {
      fetchHealth().then(setHealth).catch(() => {});
    }
  }, [activeView]);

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
    setActiveView("chat");
    hydrateUserData();
  };

  const handleProfileUpdated = (profile: UserProfile) => {
    setUser(profile);
    hydrateUserData();
    pushToast({ kind: "success", title: "Safety profile updated", message: `${profile.city} · ${profile.diet}` });
  };

  const handleLogout = () => {
    stopSpeaking();
    setStoredToken(null);
    setUser(null);
    setCart(null);
    setPreferences(null);
    setSuggestions(null);
    setThreads([]);
    setMessages([]);
    setThreadId(null);
    setAuthModalMode("auth");
    setAuthModalOpen(true);
  };

  const handleNewChat = () => {
    stopSpeaking();
    setMessages([]);
    setThreadId(null);
    setActiveView("chat");
  };

  const handleSelectThread = async (tid: string) => {
    try {
      const res = await getThreadApi(tid);
      setThreadId(res.thread.id);
      setMessages(
        res.thread.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          tool_traces: (m.tool_traces || []) as unknown as ToolTrace[],
          order_id: m.order_id,
          created_at: m.created_at,
        }))
      );
      setActiveView("chat");
    } catch {
      pushToast({ kind: "warning", title: "Could not load conversation" });
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!user || streaming) return;
    stopSpeaking();
    setActiveView("chat");

    const userMsgId = `u_${Date.now()}`;
    const assistantMsgId = `a_${Date.now() + 1}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: text, tool_traces: [] },
      { id: assistantMsgId, role: "assistant", content: "", tool_traces: [], streaming: true },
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
                m.id === assistantMsgId ? { ...m, tool_traces: [...m.tool_traces, newTrace] } : m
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
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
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
      getCartApi().then((r) => setCart(r.cart)).catch(() => {});
      listThreadsApi().then((r) => setThreads(r.threads || [])).catch(() => {});
      fetchHealth().then(setHealth).catch(() => {});
    }
  };

  const handleQuickAddDish = async (dishId: string, dishName: string) => {
    try {
      const res = await addCartItemApi({ dish_id: dishId, quantity: 1 });
      setCart(res.cart);
      pushToast({
        kind: "success",
        title: `Added ${dishName}`,
        message: `Cart total ₹${res.cart.total_inr} · ETA ~${res.cart.eta_minutes}m`,
      });
    } catch (err) {
      const e = err as Error & { code?: string };
      pushToast({
        kind: e.code === "DIFFERENT_RESTAURANT_CONFLICT" ? "warning" : "blocked",
        title: e.code || "Guardrail Blocked",
        message: e.message,
      });
    }
  };

  const handleOrderPlacedFromSidebar = (order: OrderData) => {
    setCart((prev) =>
      prev
        ? {
            ...prev,
            empty: true,
            items: [],
            item_count: 0,
            total_inr: 0,
            subtotal_inr: 0,
            gst_inr: 0,
            delivery_fee_inr: 0,
          }
        : null
    );
    setActiveView("chat");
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
    pushToast({ kind: "success", title: `Order ${order.order_id} Placed!` });
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#08080A]">
      <SidebarNav
        activeView={activeView}
        user={user}
        health={health}
        threads={threads}
        activeThreadId={threadId}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onSelectView={setActiveView}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        onOpenProfile={() => {
          setAuthModalMode("profile");
          setAuthModalOpen(true);
        }}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <HeaderBar
          activeView={activeView}
          user={user}
          health={health}
          cartCount={cart?.item_count || 0}
          cartTotal={cart?.total_inr || 0}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenProfile={() => {
            setAuthModalMode("profile");
            setAuthModalOpen(true);
          }}
          onToggleCart={() => setMobileCartOpen((v) => !v)}
        />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {activeView === "chat" && (
              <>
                {messages.length > 0 && (suggestions || preferences?.quick_reorder_prompt) && (
                  <div className="border-b border-white/[0.06] bg-[#0B0B0F]/80 px-4 py-2">
                    <div className="mx-auto max-w-4xl">
                      <SuggestionChips
                        context={suggestions}
                        preferences={preferences}
                        onSelectPrompt={handleSendMessage}
                        compact
                      />
                    </div>
                  </div>
                )}

                <ChatPanel
                  user={user}
                  messages={messages}
                  onQuickReply={handleSendMessage}
                  onQuickAddDish={handleQuickAddDish}
                  onExploreCuisine={(c) => {
                    setExploreCuisine(c);
                    setExploreRestaurantId(null);
                    setActiveView("explore");
                  }}
                  onInspectRestaurant={(rid) => {
                    setExploreRestaurantId(rid);
                    setActiveView("explore");
                  }}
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
              </>
            )}

            {activeView === "explore" && user && (
              <ExploreView
                user={user}
                initialCuisine={exploreCuisine}
                initialRestaurantId={exploreRestaurantId}
                onCartUpdated={setCart}
                onAskGenie={(prompt) => {
                  setExploreRestaurantId(null);
                  handleSendMessage(prompt);
                }}
                onToast={pushToast}
              />
            )}

            {activeView === "orders" && (
              <OrdersView
                preferences={preferences}
                onReorder={(prompt) => handleSendMessage(prompt)}
              />
            )}

            {activeView === "mcp" && (
              <McpLabView
                health={health}
                user={user}
                onRunScenario={(prompt) => handleSendMessage(prompt)}
              />
            )}
          </section>

          <CartSidebar
            cart={cart}
            mobileOpen={mobileCartOpen}
            onCloseMobile={() => setMobileCartOpen(false)}
            onCartUpdated={setCart}
            onOrderPlaced={handleOrderPlacedFromSidebar}
            onOpenGroupOrder={() => setGroupOpen(true)}
          />
        </div>
      </div>

      <AuthModal
        open={authModalOpen}
        mode={authModalMode}
        currentUser={user}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        onProfileUpdated={handleProfileUpdated}
      />

      <GroupOrderModal
        open={groupOpen}
        restaurantId={cart?.restaurant?.id}
        onClose={() => setGroupOpen(false)}
        onMerged={(updatedCart) => {
          setCart(updatedCart);
          pushToast({ kind: "success", title: "Group order merged safely!" });
        }}
      />

      <ToastBar toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
