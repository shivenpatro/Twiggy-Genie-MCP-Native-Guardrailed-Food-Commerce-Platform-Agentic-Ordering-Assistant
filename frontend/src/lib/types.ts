export interface UserProfile {
  id: string;
  email: string;
  name: string;
  city: string;
  address: string;
  latitude: number;
  longitude: number;
  diet: "veg" | "nonveg" | "jain" | "eggetarian";
  allergens: string[];
  default_budget: number;
  is_eval_user?: boolean;
  created_at?: string;
}

export interface RestaurantInfo {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  injection_sanitized?: boolean;
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price_inr: number;
  quantity: number;
  line_total_inr: number;
  prep_minutes: number;
  notes: string;
}

export interface CartState {
  empty: boolean;
  restaurant: RestaurantInfo | null;
  items: CartItem[];
  item_count: number;
  subtotal_inr: number;
  gst_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  distance_km: number;
  prep_time_minutes: number;
  travel_time_minutes: number;
  eta_minutes: number;
  default_budget_inr: number;
  budget_exceeded: boolean;
  budget_delta_inr: number;
  requires_high_value_confirmation: boolean;
  high_value_threshold_inr: number;
  cart_hash: string;
}

export interface OrderPreview {
  ok: boolean;
  confirmation_id: string;
  expires_at: string;
  ttl_seconds: number;
  restaurant: RestaurantInfo;
  items: CartItem[];
  subtotal_inr: number;
  gst_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  distance_km: number;
  prep_time_minutes: number;
  travel_time_minutes: number;
  eta_minutes: number;
  delivery_address: string;
  default_budget_inr: number;
  budget_warning: boolean;
  budget_delta_inr: number;
  requires_high_value_confirmation: boolean;
  high_value_threshold_inr: number;
  message: string;
}

export interface OrderEventItem {
  status: string;
  message: string;
  timestamp: string;
}

export interface OrderData {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_cuisine?: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  can_cancel: boolean;
  is_terminal: boolean;
  subtotal_inr: number;
  gst_inr: number;
  delivery_fee_inr: number;
  total_inr: number;
  distance_km: number;
  prep_time_minutes: number;
  travel_time_minutes: number;
  eta_minutes: number;
  eta_remaining_minutes: number;
  delivery_address: string;
  high_value_confirmed: boolean;
  created_at: string;
  items: {
    dish_id: string;
    name: string;
    unit_price_inr: number;
    quantity: number;
    line_total_inr: number;
    notes?: string;
  }[];
  events: OrderEventItem[];
}

export interface ToolTrace {
  call_id: string;
  name: string;
  args: Record<string, unknown>;
  duration_ms?: number;
  guardrail_status?: "passed" | "blocked" | "warning" | "info" | "running";
  summary?: string;
  raw_result?: Record<string, unknown>;
}

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  tool_traces: ToolTrace[];
  order_id?: string | null;
  order_snapshot?: OrderData | null;
  created_at?: string;
  agent_mode?: string;
  streaming?: boolean;
}

export interface PreferenceSummary {
  total_orders: number;
  avg_spend_inr: number;
  typical_spice_level: number | null;
  top_restaurants: { restaurant_id: string; name: string; order_count: number }[];
  frequent_dishes: {
    dish_id: string;
    name: string;
    restaurant_id: string;
    restaurant_name: string;
    price_inr: number;
    total_qty: number;
  }[];
  quick_reorder_prompt: string | null;
}

export interface SuggestionChip {
  label: string;
  prompt: string;
  reason: string;
}

export interface SuggestionContext {
  city: string;
  ist_time: string;
  meal_band: string;
  tagline: string;
  weather: {
    temp_c: number;
    condition: string;
    kind: string;
    precipitation_mm: number;
    is_live: boolean;
  };
  chips: SuggestionChip[];
}

export interface GroupOrderMenuItem {
  id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export interface GroupOrderItem {
  id: number;
  participant_name: string;
  participant_diet: string;
  participant_allergens: string[];
  dish_id: string;
  dish_name: string;
  veg_type: string;
  allergens: string[];
  unit_price_inr: number;
  quantity: number;
  line_total_inr: number;
  notes: string;
}

export interface GroupOrderData {
  id: string;
  share_code: string;
  status: string;
  created_at: string;
  restaurant: RestaurantInfo;
  items: GroupOrderItem[];
  participants: Record<string, GroupOrderItem[]>;
  subtotal_inr: number;
  item_count: number;
  menu: GroupOrderMenuItem[];
}

export interface HealthInfo {
  status: string;
  service: string;
  database: string;
  restaurants: number;
  dishes: number;
  mcp_ready: boolean;
  mcp_endpoint: string;
  agent_mode: string;
  configured_providers: string[];
  injections_neutralized_logged: number;
}

export interface HighlightDish {
  id: string;
  name: string;
  price: number;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
}

export interface ExploreRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  injection_sanitized?: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  prep_time_minutes: number;
  travel_time_minutes: number;
  eta_minutes: number;
  matching_safe_dishes: number;
  top_safe_dishes: HighlightDish[];
}

export interface MenuDish {
  id: string;
  restaurant_id: string;
  name: string;
  description: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  distance_km: number;
  travel_time_minutes: number;
  eta_minutes: number;
  is_safe_for_user: boolean;
  safety_issues: string[];
  safety_codes: string[];
}

export interface MenuResponse {
  restaurant: RestaurantInfo & {
    distance_km: number;
    travel_time_minutes: number;
    eta_minutes: number;
    price_band: number;
  };
  user_safety_profile: {
    diet: string;
    allergens: string[];
    default_budget_inr: number;
  };
  total_dishes: number;
  safe_dish_count: number;
  dishes: MenuDish[];
}

export interface ChatThreadSummary {
  id: string;
  title: string;
  updated_at: string;
}

export type AppView = "chat" | "explore" | "orders" | "mcp";

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export const DIETS: { value: UserProfile["diet"]; label: string; color: string }[] = [
  { value: "veg", label: "Veg", color: "emerald" },
  { value: "jain", label: "Jain", color: "lime" },
  { value: "eggetarian", label: "Eggetarian", color: "amber" },
  { value: "nonveg", label: "Non-Veg", color: "rose" },
];
export const ALLERGENS = [
  { key: "peanut", label: "Peanut" },
  { key: "tree_nut", label: "Tree Nut" },
  { key: "dairy", label: "Dairy" },
  { key: "gluten", label: "Gluten" },
  { key: "shellfish", label: "Shellfish" },
  { key: "soy", label: "Soy" },
  { key: "egg", label: "Egg" },
  { key: "sesame", label: "Sesame" },
] as const;
