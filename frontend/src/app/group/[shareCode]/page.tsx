"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Flame,
  Users,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Search,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  addGroupOrderItemApi,
  deleteGroupOrderItemApi,
  getGroupOrderPublicApi,
} from "@/lib/api";
import { getCuisineImage } from "@/lib/cuisine";
import { ALLERGENS, DIETS, type GroupOrderData } from "@/lib/types";
import { DietMark, SpiceMeter } from "@/components/DietMark";

export default function GroupOrderPage() {
  const params = useParams<{ shareCode: string }>();
  const shareCode = String(params?.shareCode || "").toUpperCase();

  const [group, setGroup] = useState<GroupOrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [participantName, setParticipantName] = useState("");
  const [diet, setDiet] = useState("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [busyDishId, setBusyDishId] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await getGroupOrderPublicApi(shareCode);
      setGroup(res.group_order);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Group order not found");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!shareCode) return;
    load();
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [shareCode]);

  const toggleAlg = (alg: string) =>
    setAllergens((prev) =>
      prev.includes(alg) ? prev.filter((a) => a !== alg) : [...prev, alg]
    );

  const handleAdd = async (dishId: string, dishName: string) => {
    if (!participantName.trim()) {
      setError("Please enter your name first before adding a dish.");
      return;
    }
    setBusyDishId(dishId);
    setError(null);
    setFeedback(null);
    try {
      const res = await addGroupOrderItemApi(shareCode, {
        participant_name: participantName.trim(),
        participant_diet: diet,
        participant_allergens: allergens,
        dish_id: dishId,
        quantity: 1,
        notes,
      });
      setGroup(res.group_order);
      setFeedback(`Added ${dishName} for ${participantName.trim()}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add dish");
    } finally {
      setBusyDishId(null);
    }
  };

  const handleRemove = async (itemId: number) => {
    try {
      const res = await deleteGroupOrderItemApi(shareCode, itemId);
      setGroup(res.group_order);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove item");
    }
  };

  const filteredMenu = (group?.menu || []).filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase().trim())
  );

  return (
    <div className="min-h-screen bg-[#08080A] px-4 py-8 text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A1F] to-amber-500 brand-glow">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-white">
                Group Order <span className="font-mono text-[#FF5A1F]">#{shareCode}</span>
              </h1>
              <p className="text-xs text-zinc-400">
                Add your dishes below — host merges safe items into one checkout.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Genie
          </Link>
        </div>

        {loading && <div className="h-44 rounded-3xl animate-shimmer" />}

        {error && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {feedback && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </div>
        )}

        {group && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              {/* Hero Restaurant Banner */}
              <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101015]">
                <img
                  src={getCuisineImage(group.restaurant.cuisine)}
                  alt={group.restaurant.cuisine}
                  className="h-40 w-full object-cover opacity-70"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D11] via-[#0D0D11]/55 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-extrabold text-white">
                      {group.restaurant.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-zinc-300">
                      <span>{group.restaurant.cuisine}</span> · <span>{group.restaurant.city}</span> ·
                      <span className="inline-flex items-center gap-0.5 text-amber-300">
                        <Star className="h-3 w-3 fill-amber-400" /> {group.restaurant.rating}
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-[10px] font-bold uppercase text-emerald-300 backdrop-blur">
                    {group.status}
                  </span>
                </div>
              </div>

              {/* Participant Details Card */}
              <div className="surface-card rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-sm font-bold text-white">Your Profile</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    placeholder="Your name (e.g., Priya)"
                    className="rounded-xl border border-white/10 bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note (e.g., extra spicy)"
                    className="rounded-xl border border-white/10 bg-[#08080A] px-3 py-2 text-sm text-white focus:border-[#FF5A1F] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      onClick={() => setDiet(d.value)}
                      className={`rounded-xl border px-3 py-1 text-xs font-bold transition ${
                        diet === d.value
                          ? "border-emerald-500/70 bg-emerald-500/20 text-emerald-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-400"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => (
                    <button
                      type="button"
                      key={a.key}
                      onClick={() => toggleAlg(a.key)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] transition ${
                        allergens.includes(a.key)
                          ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                          : "border-white/10 bg-white/[0.03] text-zinc-400"
                      }`}
                    >
                      {allergens.includes(a.key) ? `No ${a.label}` : a.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search Menu */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter menu dishes..."
                  className="w-full rounded-xl border border-white/[0.08] bg-[#121218] py-2.5 pl-9 pr-3 text-sm text-white placeholder-zinc-500 focus:border-[#FF5A1F] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredMenu.map((dish) => {
                  const algConflict = dish.allergens.some((a) => allergens.includes(a));
                  return (
                    <div
                      key={dish.id}
                      className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                        algConflict
                          ? "border-rose-500/25 bg-[#160F12]"
                          : "surface-card hover:border-[#FF5A1F]/40"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <DietMark vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                            <h4 className="font-display text-sm font-bold text-white">
                              {dish.name}
                            </h4>
                          </div>
                          <span className="font-mono text-sm font-bold text-orange-300">
                            ₹{dish.price}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-2 text-[10.5px] text-zinc-400">
                          <SpiceMeter level={dish.spice_level} />
                          <span>⭐ {dish.rating}</span>
                        </div>
                        {dish.allergens.length > 0 && (
                          <p className="mt-1.5 text-[10px] text-rose-300">
                            Contains: {dish.allergens.join(", ")}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => handleAdd(dish.id, dish.name)}
                        disabled={busyDishId === dish.id || group.status !== "OPEN"}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FF5A1F]/20 py-2 text-xs font-bold text-orange-200 transition hover:bg-[#FF5A1F] hover:text-white disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {busyDishId === dish.id ? "Adding…" : "Add to Group"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Group Basket */}
            <div className="surface-card h-fit rounded-2xl p-5 lg:sticky lg:top-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-[#FF5A1F]" />
                  Shared Basket ({group.item_count})
                </h3>
                <span className="font-mono text-sm font-bold text-orange-300">
                  ₹{group.subtotal_inr}
                </span>
              </div>

              {group.items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-500">
                  No picks yet — be the first to add a dish!
                </p>
              ) : (
                <div className="space-y-2">
                  {group.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0B0B0F] px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {it.quantity}× {it.dish_name}
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          {it.participant_name} · ₹{it.line_total_inr}
                        </p>
                      </div>
                      <button
                        onClick={() => handleRemove(it.id)}
                        className="rounded-lg p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-[11px] text-emerald-200/90">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  <strong>Strict Block on Merge:</strong> When the host merges, any item
                  conflicting with the host&apos;s allergens or diet is blocked automatically.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
