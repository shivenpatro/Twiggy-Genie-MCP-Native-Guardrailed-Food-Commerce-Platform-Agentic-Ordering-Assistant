"use client";

import { useEffect, useState } from "react";
import { Search, ArrowLeft, Plus, Lock, Check } from "lucide-react";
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
            title: "Could not load index",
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
        message: `Ticket total ₹${res.cart.total_inr} · ETA ${res.cart.eta_minutes} min`,
      });
    } catch (err) {
      const e = err as Error & { code?: string };
      onToast({
        kind: e.code === "DIFFERENT_RESTAURANT_CONFLICT" ? "warning" : "blocked",
        title: e.code || "GUARDRAIL_VIOLATION",
        message: e.message,
      });
    } finally {
      setAddingDishId(null);
    }
  };

  if (menuLoading) {
    return (
      <div className="flex-1 overflow-y-auto p-6 sm:p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-48 animate-shimmer border border-[#D5CBB9]" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 animate-shimmer border border-[#D5CBB9]" />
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
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 animate-paper-settle">
        <div className="mx-auto max-w-5xl space-y-6">
          <button
            onClick={() => setSelectedMenu(null)}
            className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#5A6258] transition hover:text-[#16211A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Kitchen Index
          </button>

          {/* Editorial Split Restaurant Masthead */}
          <div className="grid grid-cols-1 overflow-hidden border border-[#16211A] bg-[#FFFDF9] md:grid-cols-12">
            <div className="relative md:col-span-5">
              <img
                src={getCuisineImage(rest.cuisine)}
                alt={rest.cuisine}
                className={`h-52 w-full object-cover md:h-full ${!rest.is_open ? "grayscale opacity-60" : ""}`}
              />
            </div>
            <div className="flex flex-col justify-between p-6 md:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.16em]">
                  <span className="border border-[#D5CBB9] px-1.5 py-0.5 text-[#5A6258]">
                    {rest.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 font-semibold ${
                      rest.is_open
                        ? "bg-[#1D4331] text-[#F4EFE6]"
                        : "bg-[#B8472A] text-[#FFFDF9]"
                    }`}
                  >
                    {rest.is_open ? "OPEN" : "CLOSED"}
                  </span>
                  {rest.injection_sanitized && (
                    <span className="border border-[#1D4331] bg-[#E6EEE9] px-2 py-0.5 font-semibold text-[#1D4331]">
                      Injection Stripped
                    </span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#16211A]">
                  {rest.name}
                </h2>
                <p className="mt-1 font-mono text-[10.5px] uppercase tracking-wider text-[#5A6258]">
                  {rest.cuisine} · {rest.city} · {rest.open_hours} · Rating {rest.rating.toFixed(1)} ·{" "}
                  {rest.distance_km} km ({rest.eta_minutes}m)
                </p>
                <p className="mt-3 text-[13.5px] leading-relaxed text-[#5A6258]">
                  {rest.description}
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#D5CBB9] pt-4">
                <span className="font-mono text-[10.5px] text-[#1D4331]">
                  {selectedMenu.safe_dish_count} / {selectedMenu.total_dishes} DISHES SAFE FOR{" "}
                  {user.diet.toUpperCase()}
                </span>
                <button
                  onClick={() => onAskGenie(`recommend a safe dish from ${rest.id}`)}
                  className="border border-[#16211A] bg-[#1D4331] px-4 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#F4EFE6] shadow-[2px_2px_0px_#16211A] transition hover:-translate-x-0.5 hover:-translate-y-0.5"
                >
                  Ask Genie to Pick
                </button>
              </div>
            </div>
          </div>

          {/* Menu Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#16211A] pb-2.5">
            <h3 className="font-display text-xl font-bold text-[#16211A]">
              Menu <em className="italic text-[#5A6258]">({dishes.length})</em>
            </h3>
            <button
              onClick={() => setOnlySafeDishes((v) => !v)}
              className={`inline-flex items-center gap-1.5 border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition ${
                onlySafeDishes
                  ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                  : "border-[#D5CBB9] bg-[#FFFDF9] text-[#5A6258] hover:border-[#16211A]"
              }`}
            >
              {onlySafeDishes && <Check className="h-3 w-3" />}
              Safe Only
            </button>
          </div>

          {/* Menu Sheet — Classic Two-Column Printed Menu */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dishes.map((dish) => {
              const safe = dish.is_safe_for_user;
              return (
                <div
                  key={dish.id}
                  className={`flex flex-col justify-between border p-4 transition ${
                    safe
                      ? "print-card"
                      : "border-[#B8472A]/45 bg-[#F6E7E2]/55"
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <DietMark vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                        <span className="truncate font-display text-[16px] font-bold text-[#16211A]">
                          {dish.name}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[14px] font-semibold text-[#16211A]">
                        ₹{dish.price}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                      <span>{dish.id}</span>
                      <SpiceMeter level={dish.spice_level} />
                      <span>{dish.rating.toFixed(1)}</span>
                      <span>{dish.eta_minutes} MIN</span>
                    </div>

                    {dish.allergens.length > 0 && (
                      <p className="mt-2 font-mono text-[9.5px] uppercase tracking-wider text-[#8A8374]">
                        Contains: {dish.allergens.join(", ")}
                      </p>
                    )}

                    {!safe && dish.safety_issues.length > 0 && (
                      <p className="mt-2 border-l-2 border-[#B8472A] pl-2.5 font-mono text-[10px] leading-snug text-[#B8472A]">
                        {dish.safety_issues[0]}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end border-t border-dashed border-[#D5CBB9] pt-3">
                    <button
                      onClick={() => handleAdd(dish.id, dish.name)}
                      disabled={addingDishId === dish.id}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] transition ${
                        !rest.is_open
                          ? "border-[#16211A]/40 bg-transparent text-[#5A6258] hover:border-[#B8472A] hover:text-[#B8472A]"
                          : safe
                            ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6] hover:bg-[#16211A]"
                            : "border-[#B8472A] bg-transparent text-[#B8472A] hover:bg-[#B8472A] hover:text-[#FFFDF9]"
                      }`}
                    >
                      {!rest.is_open ? (
                        <><Lock className="h-3 w-3" /> Test Closed Rule</>
                      ) : safe ? (
                        <><Plus className="h-3 w-3" /> {addingDishId === dish.id ? "Adding..." : "Add to Ticket"}</>
                      ) : (
                        <>Test Guardrail Block</>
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

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 animate-paper-settle">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#16211A] pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#B8472A]">
              Directory · 120 Kitchens · 3,000 Dishes
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#16211A] sm:text-4xl">
              The Kitchen <em className="italic text-[#1D4331]">Index</em>
            </h1>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A6258]">
            {loading ? "Scanning..." : `${restaurants.length} listed in ${city}`}
          </p>
        </div>

        {/* Clean Hairline Filter Bar */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6258]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search dish, kitchen, or ID (e.g. R007)..."
                className="w-full border border-[#D5CBB9] bg-[#FFFDF9] py-2 pl-9 pr-3 text-sm text-[#16211A] placeholder-[#8A8374] focus:border-[#16211A] focus:outline-none"
              />
            </div>

            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="border border-[#D5CBB9] bg-[#FFFDF9] px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[#16211A] focus:border-[#16211A] focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              onClick={() => setFastOnly((v) => !v)}
              className={`border px-3 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition ${
                fastOnly
                  ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                  : "border-[#D5CBB9] bg-[#FFFDF9] text-[#5A6258] hover:border-[#16211A]"
              }`}
            >
              Under 30m
            </button>

            <button
              onClick={() => setOnlyOpen((v) => !v)}
              className={`border px-3 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider transition ${
                onlyOpen
                  ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                  : "border-[#D5CBB9] bg-[#FFFDF9] text-[#5A6258] hover:border-[#16211A]"
              }`}
            >
              Open Only
            </button>
          </div>

          <div className="flex gap-5 overflow-x-auto border-b border-[#D5CBB9] pb-2 no-scrollbar">
            <button
              onClick={() => setCuisine("")}
              className={`shrink-0 pb-1 font-mono text-[10.5px] uppercase tracking-[0.14em] transition ${
                cuisine === ""
                  ? "border-b-2 border-[#1D4331] font-semibold text-[#16211A]"
                  : "text-[#5A6258] hover:text-[#16211A]"
              }`}
            >
              All
            </button>
            {ALL_CUISINES.map((c) => (
              <button
                key={c}
                onClick={() => setCuisine(cuisine === c ? "" : c)}
                className={`shrink-0 pb-1 font-mono text-[10.5px] uppercase tracking-[0.14em] transition ${
                  cuisine === c
                    ? "border-b-2 border-[#1D4331] font-semibold text-[#16211A]"
                    : "text-[#5A6258] hover:text-[#16211A]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Gallery Restaurant Grid */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-72 animate-shimmer border border-[#D5CBB9]" />
              ))
            : restaurants.map((r) => (
                <button
                  key={r.id}
                  onClick={() => openMenu(r.id)}
                  className="print-card print-card-interactive group overflow-hidden text-left"
                >
                  <div className="relative overflow-hidden border-b border-[#D5CBB9]">
                    <img
                      src={getCuisineImage(r.cuisine)}
                      alt={r.cuisine}
                      className={`aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-105 ${
                        r.is_open ? "" : "opacity-50 grayscale"
                      }`}
                    />
                    {!r.is_open ? (
                      <span className="absolute left-3 top-3 bg-[#B8472A] px-2 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#FFFDF9]">
                        Closed
                      </span>
                    ) : r.injection_sanitized ? (
                      <span className="absolute left-3 top-3 bg-[#1D4331] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6]">
                        Sanitized
                      </span>
                    ) : null}
                    <span className="absolute bottom-2 right-2 bg-[#FFFDF9] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#16211A]">
                      {r.id}
                    </span>
                  </div>

                  <div className="p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="truncate font-display text-[19px] font-bold text-[#16211A] group-hover:text-[#1D4331]">
                        {r.name}
                      </h3>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#9F7014]">
                        {r.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-[#5A6258]">
                      {r.cuisine} · {r.eta_minutes} MIN · {r.distance_km} KM
                    </p>
                    <p className="mt-2 line-clamp-1 text-xs text-[#767D73]">{r.description}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-dashed border-[#D5CBB9] pt-2.5 font-mono text-[10px]">
                      <span className="font-semibold text-[#1D4331]">
                        {r.matching_safe_dishes} SAFE
                      </span>
                      <span className="uppercase tracking-wider text-[#16211A] group-hover:text-[#B8472A]">
                        Read Menu →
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
