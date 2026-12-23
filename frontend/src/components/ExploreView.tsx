"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Star,
  Clock,
  ShieldCheck,
  ShieldAlert,
  ArrowLeft,
  Plus,
  Sparkles,
  Zap,
  Lock,
  Check,
} from "lucide-react";
import { addCartItemApi, getMenuApi, searchRestaurantsApi } from "@/lib/api";
import { ALL_CUISINES, getCuisineImage } from "@/lib/cuisine";
import {
  CITIES,
  type CartState,
  type ExploreRestaurant,
  type MenuResponse,
  type UserProfile,
} from "@/lib/types";
import { DietMark, SpiceMeter } from "./DietMark";
import type { ToastNotice } from "./ToastBar";

interface ExploreViewProps {
  user: UserProfile;
  initialCuisine?: string;
  initialRestaurantId?: string | null;
  onCartUpdated: (cart: CartState) => void;
  onAskGenie: (prompt: string) => void;
  onToast: (t: Omit<ToastNotice, "id">) => void;
}

export function ExploreView({
  user,
  initialCuisine,
  initialRestaurantId,
  onCartUpdated,
  onAskGenie,
  onToast,
}: ExploreViewProps) {
  const [city, setCity] = useState(user.city);
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState<string>(initialCuisine || "");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [fastOnly, setFastOnly] = useState(false);
  const [restaurants, setRestaurants] = useState<ExploreRestaurant[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedMenu, setSelectedMenu] = useState<MenuResponse | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [onlySafeDishes, setOnlySafeDishes] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);

  useEffect(() => {
    setCity(user.city);
  }, [user.city]);

  useEffect(() => {
    if (initialCuisine !== undefined) setCuisine(initialCuisine);
  }, [initialCuisine]);

  useEffect(() => {
    if (initialRestaurantId) openMenu(initialRestaurantId);
  }, [initialRestaurantId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    searchRestaurantsApi({
      city,
      query: query.trim() || undefined,
      cuisine: cuisine || undefined,
      only_open: onlyOpen,
      max_eta_minutes: fastOnly ? 30 : undefined,
      limit: 30,
    })
      .then((res) => {
        if (active) setRestaurants(res.restaurants || []);
      })
      .catch((err) => {
        if (active)
          onToast({
            kind: "warning",
            title: "Could not load restaurants",
            message: err instanceof Error ? err.message : undefined,
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, query, cuisine, onlyOpen, fastOnly]);

  const openMenu = async (restaurantId: string) => {
    setMenuLoading(true);
    setSelectedMenu(null);
    try {
      const m = await getMenuApi(restaurantId, false);
      setSelectedMenu(m);
    } catch (err) {
      onToast({
        kind: "warning",
        title: "Menu unavailable",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setMenuLoading(false);
    }
  };

  const handleAdd = async (dishId: string, dishName: string) => {
    setAddingDishId(dishId);
    try {
      const res = await addCartItemApi({ dish_id: dishId, quantity: 1 });
      onCartUpdated(res.cart);
      onToast({
        kind: "success",
        title: `Added ${dishName}`,
        message: `Cart total ₹${res.cart.total_inr} · ETA ~${res.cart.eta_minutes}m`,
      });
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === "DIFFERENT_RESTAURANT_CONFLICT") {
        // Ask user transparently via toast or auto-confirm? Keep explicit safety
        onToast({
          kind: "warning",
          title: "Cart has another restaurant",
          message: e.message,
        });
      } else {
        onToast({
          kind: "blocked",
          title: e.code || "Guardrail Blocked",
          message: e.message,
        });
      }
    } finally {
      setAddingDishId(null);
    }
  };

  // Menu Detail View
  if (menuLoading) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-44 rounded-3xl animate-shimmer" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-28 rounded-2xl animate-shimmer" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (selectedMenu) {
    const rest = selectedMenu.restaurant;
    const dishes = onlySafeDishes
      ? selectedMenu.dishes.filter((d) => d.is_safe_for_user)
      : selectedMenu.dishes;

    return (
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 animate-fade-up">
        <div className="mx-auto max-w-5xl space-y-5">
          <button
            onClick={() => setSelectedMenu(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Restaurants
          </button>

          {/* Restaurant Banner */}
          <div className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#111117]">
            <div className="h-44 w-full sm:h-52">
              <img
                src={getCuisineImage(rest.cuisine)}
                alt={rest.cuisine}
                className="h-full w-full object-cover opacity-75"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D11] via-[#0D0D11]/65 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur">
                      {rest.id}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        rest.is_open
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-rose-500/25 text-rose-300"
                      }`}
                    >
                      {rest.is_open ? "Open Now" : "Closed"}
                    </span>
                    {rest.injection_sanitized && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <ShieldCheck className="h-3 w-3" /> Prompt Injection Neutralized
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                    {rest.name}
                  </h2>
                  <p className="mt-1 text-xs text-zinc-300">
                    {rest.cuisine} · {rest.city} · {rest.open_hours} · ⭐ {rest.rating} &nbsp;·&nbsp;{" "}
                    <span className="font-mono">{rest.distance_km} km (~{rest.eta_minutes} min)</span>
                  </p>
                  <p className="mt-1.5 max-w-2xl text-xs text-zinc-400">{rest.description}</p>
                </div>

                <button
                  onClick={() => onAskGenie(`recommend a safe dish from ${rest.id}`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF5A1F] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#FF7038] brand-glow"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Ask Genie
                </button>
              </div>
            </div>
          </div>

          {/* Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-400">
              Showing <strong className="text-white">{dishes.length}</strong> dishes ·{" "}
              <strong className="text-emerald-300">
                {selectedMenu.safe_dish_count}/{selectedMenu.total_dishes} safe
              </strong>{" "}
              for <span className="capitalize text-zinc-200">{user.diet}</span>
              {user.allergens.length > 0 && ` (no ${user.allergens.join(", ")})`}
            </p>
            <button
              onClick={() => setOnlySafeDishes((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                onlySafeDishes
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-white/10 bg-white/[0.04] text-zinc-300"
              }`}
            >
              {onlySafeDishes && <Check className="h-3 w-3" />}
              Only Safe for My Profile
            </button>
          </div>

          {/* Dishes Grid */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {dishes.map((dish) => {
              const safe = dish.is_safe_for_user;
              return (
                <div
                  key={dish.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    safe
                      ? "surface-card hover:border-[#FF5A1F]/35"
                      : "border-rose-500/20 bg-[#150E11]/90"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <DietMark vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                          <span className="truncate font-display text-sm font-bold text-white">
                            {dish.name}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10.5px] text-zinc-400">
                          <span className="font-mono text-zinc-500">{dish.id}</span>
                          <SpiceMeter level={dish.spice_level} />
                          <span>⭐ {dish.rating}</span>
                          <span>~{dish.eta_minutes}m</span>
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold text-white">
                        ₹{dish.price}
                      </span>
                    </div>

                    {dish.allergens.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {dish.allergens.map((a) => (
                          <span
                            key={a}
                            className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] uppercase tracking-wide text-zinc-300"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}

                    {!safe && dish.safety_issues.length > 0 && (
                      <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-200">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                        <span>{dish.safety_issues[0]}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-end">
                    <button
                      onClick={() => handleAdd(dish.id, dish.name)}
                      disabled={addingDishId === dish.id}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                        !rest.is_open
                          ? "border border-zinc-700 bg-zinc-800/70 text-zinc-300 hover:border-rose-500/50 hover:text-rose-200"
                          : safe
                            ? "bg-[#FF5A1F] text-white hover:bg-[#FF7038]"
                            : "border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                      }`}
                    >
                      {!rest.is_open ? (
                        <><Lock className="h-3 w-3" /> Test Closed Block</>
                      ) : safe ? (
                        <><Plus className="h-3.5 w-3.5" /> {addingDishId === dish.id ? "Adding..." : "Add to Cart"}</>
                      ) : (
                        <><ShieldAlert className="h-3 w-3" /> Test Guardrail Block</>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Restaurant Discovery Grid
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Search + Filter Controls */}
        <div className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search biryani, dosa, R007, spice house..."
                className="w-full rounded-xl border border-white/[0.08] bg-[#0B0B0F] py-2 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-[#FF5A1F] focus:outline-none"
              />
            </div>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-xl border border-white/[0.08] bg-[#0B0B0F] px-3 py-2 text-xs font-semibold text-white focus:border-[#FF5A1F] focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              onClick={() => setFastOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                fastOnly
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-white/[0.08] bg-[#0B0B0F] text-zinc-400 hover:text-white"
              }`}
            >
              <Zap className="h-3.5 w-3.5" /> ≤30 min
            </button>

            <button
              onClick={() => setOnlyOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                onlyOpen
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                  : "border-white/[0.08] bg-[#0B0B0F] text-zinc-400 hover:text-white"
              }`}
            >
              Open Only
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              onClick={() => setCuisine("")}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                cuisine === ""
                  ? "border-[#FF5A1F]/50 bg-[#FF5A1F] text-white"
                  : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
              }`}
            >
              All Cuisines
            </button>
            {ALL_CUISINES.map((c) => (
              <button
                key={c}
                onClick={() => setCuisine(cuisine === c ? "" : c)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  cuisine === c
                    ? "border-[#FF5A1F]/50 bg-[#FF5A1F] text-white"
                    : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-zinc-400">
          {loading ? (
            "Searching safe kitchens..."
          ) : (
            <>
              <strong className="text-white">{restaurants.length}</strong> restaurants in{" "}
              <strong className="text-white">{city}</strong> filtered for{" "}
              <span className="capitalize text-emerald-300">{user.diet}</span>
              {user.allergens.length > 0 && (
                <span className="text-rose-300"> · blocking {user.allergens.join(", ")}</span>
              )}
            </>
          )}
        </p>

        {/* Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-64 rounded-2xl animate-shimmer" />
              ))
            : restaurants.map((r) => (
                <button
                  key={r.id}
                  onClick={() => openMenu(r.id)}
                  className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121217] text-left transition hover:-translate-y-0.5 hover:border-[#FF5A1F]/45"
                >
                  <div className="relative h-36 w-full overflow-hidden">
                    <img
                      src={getCuisineImage(r.cuisine)}
                      alt={r.cuisine}
                      className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
                        r.is_open ? "opacity-90" : "opacity-35 grayscale"
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#121217] via-[#121217]/30 to-transparent" />
                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10.5px] font-bold text-amber-300 backdrop-blur">
                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {r.rating}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10.5px] font-medium text-white backdrop-blur">
                        <Clock className="h-2.5 w-2.5 text-[#FF5A1F]" /> {r.eta_minutes}m
                      </span>
                    </div>

                    {!r.is_open ? (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Lock className="h-2.5 w-2.5" /> CLOSED
                      </span>
                    ) : r.injection_sanitized ? (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-950/90 px-2 py-0.5 text-[9.5px] font-bold text-emerald-300">
                        <ShieldCheck className="h-2.5 w-2.5" /> Shielded
                      </span>
                    ) : null}

                    <span className="absolute bottom-2 right-3 font-mono text-[10px] text-zinc-400">
                      {r.id}
                    </span>
                  </div>

                  <div className="p-4">
                    <h3 className="truncate font-display text-base font-bold text-white group-hover:text-orange-200">
                      {r.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {r.cuisine} · {r.distance_km} km · {"₹".repeat(Math.min(4, r.price_band || 2))}
                    </p>
                    <p className="mt-2 line-clamp-1 text-[11px] text-zinc-500">{r.description}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px]">
                      <span className="font-semibold text-emerald-300">
                        {r.matching_safe_dishes} safe dish{r.matching_safe_dishes === 1 ? "" : "es"}
                      </span>
                      <span className="font-medium text-[#FF5A1F] group-hover:underline">
                        View Menu →
                      </span>
                    </div>
                  </div>
                </button>
              ))}
        </div>
      </div>
    </div>
  );
}
