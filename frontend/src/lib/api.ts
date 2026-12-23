import type {
  CartState,
  ExploreRestaurant,
  GroupOrderData,
  HealthInfo,
  MenuResponse,
  OrderData,
  OrderPreview,
  PreferenceSummary,
  SuggestionContext,
  UserProfile,
} from "./types";

export const API_BASE =
  (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

const TOKEN_KEY = "twiggy_genie_jwt";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const auth = token ?? getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (auth) headers.Authorization = `Bearer ${auth}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data?.detail || data;
    const msg =
      typeof detail === "string"
        ? detail
        : detail?.message || `Request failed (HTTP ${res.status})`;
    const err = new Error(msg) as Error & { code?: string; status?: number; payload?: unknown };
    err.code = detail?.error_code || data?.error_code;
    err.status = res.status;
    err.payload = detail;
    throw err;
  }
  return data as T;
}

export async function fetchHealth(): Promise<HealthInfo> {
  return apiFetch<HealthInfo>("/health", {}, null);
}

export async function signupApi(payload: {
  email: string;
  password: string;
  name: string;
  city: string;
  address: string;
  diet: string;
  allergens: string[];
  default_budget: number;
}): Promise<{ token: string; user: UserProfile }> {
  return apiFetch("/api/auth/signup", { method: "POST", body: JSON.stringify(payload) }, null);
}

export async function loginApi(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserProfile }> {
  return apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }, null);
}

export async function getProfileApi(token?: string): Promise<UserProfile> {
  return apiFetch("/api/profile", {}, token);
}

export async function updateProfileApi(
  payload: Partial<Pick<UserProfile, "name" | "city" | "address" | "diet" | "allergens" | "default_budget">>
): Promise<UserProfile> {
  return apiFetch("/api/profile", { method: "PUT", body: JSON.stringify(payload) });
}

export async function getCartApi(): Promise<{ ok: boolean; cart: CartState }> {
  return apiFetch("/api/cart");
}

export async function patchCartItemApi(
  dishId: string,
  quantity: number
): Promise<{ ok: boolean; cart: CartState }> {
  return apiFetch(`/api/cart/items/${encodeURIComponent(dishId)}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
}

export async function clearCartApi(): Promise<{ ok: boolean; cart: CartState }> {
  return apiFetch("/api/cart", { method: "DELETE" });
}

export async function addCartItemApi(payload: {
  dish_id: string;
  quantity?: number;
  notes?: string;
  replace_cart?: boolean;
}): Promise<{ ok: boolean; action?: string; cart: CartState }> {
  return apiFetch("/api/cart/items", {
    method: "POST",
    body: JSON.stringify({
      dish_id: payload.dish_id,
      quantity: payload.quantity ?? 1,
      notes: payload.notes ?? "",
      replace_cart: payload.replace_cart ?? false,
    }),
  });
}

export async function searchRestaurantsApi(params: {
  query?: string;
  cuisine?: string;
  city?: string;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  spice_level?: number;
  only_open?: boolean;
  limit?: number;
}): Promise<{
  city: string;
  total_matches: number;
  restaurants: ExploreRestaurant[];
}> {
  const qs = new URLSearchParams();
  if (params.query) qs.set("query", params.query);
  if (params.cuisine) qs.set("cuisine", params.cuisine);
  if (params.city) qs.set("city", params.city);
  if (params.max_price) qs.set("max_price", String(params.max_price));
  if (params.min_rating) qs.set("min_rating", String(params.min_rating));
  if (params.max_eta_minutes) qs.set("max_eta_minutes", String(params.max_eta_minutes));
  if (params.spice_level !== undefined) qs.set("spice_level", String(params.spice_level));
  if (params.only_open !== undefined) qs.set("only_open", String(params.only_open));
  qs.set("limit", String(params.limit ?? 30));
  return apiFetch(`/api/restaurants?${qs.toString()}`);
}

export async function getMenuApi(
  restaurantId: string,
  onlySafe = false
): Promise<MenuResponse> {
  return apiFetch(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?only_safe=${onlySafe}`
  );
}

export async function createEvalTokenApi(payload: {
  diet: string;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ token: string }> {
  return apiFetch("/api/eval/token", { method: "POST", body: JSON.stringify(payload) }, null);
}

export async function previewOrderApi(): Promise<OrderPreview> {
  return apiFetch("/api/orders/preview", { method: "POST" });
}

export async function placeOrderApi(
  confirmationId: string,
  highValueConfirmed = false
): Promise<{ ok: boolean; order: OrderData }> {
  return apiFetch("/api/orders", {
    method: "POST",
    body: JSON.stringify({
      confirmation_id: confirmationId,
      high_value_confirmed: highValueConfirmed,
    }),
  });
}

export async function listOrdersApi(): Promise<{ ok: boolean; orders: OrderData[] }> {
  return apiFetch("/api/orders");
}

export async function cancelOrderApi(orderId: string): Promise<{ ok: boolean; order: OrderData }> {
  return apiFetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: "POST" });
}

export async function getPreferencesApi(): Promise<{ ok: boolean; preferences: PreferenceSummary }> {
  return apiFetch("/api/preferences");
}

export async function getSuggestionsApi(): Promise<{ ok: boolean; context: SuggestionContext }> {
  return apiFetch("/api/suggestions/context");
}

export async function listThreadsApi(): Promise<{
  ok: boolean;
  threads: { id: string; title: string; updated_at: string }[];
}> {
  return apiFetch("/api/chat/threads");
}

export async function getThreadApi(threadId: string): Promise<{
  ok: boolean;
  thread: {
    id: string;
    title: string;
    messages: {
      id: string;
      role: "user" | "assistant";
      content: string;
      tool_traces: Record<string, unknown>[];
      order_id?: string | null;
      created_at: string;
    }[];
  };
}> {
  return apiFetch(`/api/chat/threads/${encodeURIComponent(threadId)}`);
}

// --- Group Orders (Bonus 3) ---
export async function createGroupOrderApi(
  restaurantId?: string
): Promise<{ ok: boolean; group_order: GroupOrderData }> {
  return apiFetch("/api/group-orders", {
    method: "POST",
    body: JSON.stringify({ restaurant_id: restaurantId || null }),
  });
}

export async function getGroupOrderPublicApi(
  shareCode: string
): Promise<{ ok: boolean; group_order: GroupOrderData }> {
  return apiFetch(`/api/group-orders/${encodeURIComponent(shareCode)}`, {}, null);
}

export async function addGroupOrderItemApi(
  shareCode: string,
  payload: {
    participant_name: string;
    participant_diet: string;
    participant_allergens: string[];
    dish_id: string;
    quantity: number;
    notes: string;
  }
): Promise<{ ok: boolean; group_order: GroupOrderData }> {
  return apiFetch(
    `/api/group-orders/${encodeURIComponent(shareCode)}/items`,
    { method: "POST", body: JSON.stringify(payload) },
    null
  );
}

export async function deleteGroupOrderItemApi(
  shareCode: string,
  itemId: number
): Promise<{ ok: boolean; group_order: GroupOrderData }> {
  return apiFetch(`/api/group-orders/${encodeURIComponent(shareCode)}/items/${itemId}`, { method: "DELETE" }, null);
}

export async function mergeGroupOrderApi(shareCode: string): Promise<{
  ok: boolean;
  share_code: string;
  merge_policy: string;
  merged_count: number;
  rejected_count: number;
  merged: { participant_name: string; dish_id: string; dish_name: string; quantity: number }[];
  rejected: { participant_name: string; dish_id: string; dish_name: string; quantity: number; error_code: string; message: string }[];
  cart: CartState;
}> {
  return apiFetch(`/api/group-orders/${encodeURIComponent(shareCode)}/merge`, { method: "POST" });
}

// --- Robust SSE Stream Parser (supports Bearer Authorization header!) ---
async function consumeSSEStream(
  response: Response,
  onEvent: (eventName: string, data: Record<string, unknown>) => void,
  signal?: AbortSignal
): Promise<void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      break;
    }
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";

    for (const block of blocks) {
      let eventName = "message";
      const dataLines: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) continue;
      try {
        const parsed = JSON.parse(dataLines.join("\n"));
        onEvent(eventName, parsed);
      } catch {
        // ignore malformed keepalive chunk
      }
    }
  }
}

export async function streamChatApi(
  payload: { thread_id?: string | null; message: string; language_hint?: string },
  onEvent: (eventName: string, data: Record<string, unknown>) => void,
  signal?: AbortSignal
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/api/chat/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(errText || `Chat stream failed (${res.status})`);
  }
  await consumeSSEStream(res, onEvent, signal);
}

export async function streamOrderApi(
  orderId: string,
  onEvent: (eventName: string, data: Record<string, unknown>) => void,
  signal: AbortSignal
): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(orderId)}/stream`, {
    method: "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: "text/event-stream",
    },
    signal,
  });
  if (!res.ok) {
    throw new Error(`Order SSE stream failed (${res.status})`);
  }
  await consumeSSEStream(res, onEvent, signal);
}
