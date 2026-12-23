"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Flame, Users, Plus, Trash2, AlertTriangle, CheckCircle2, ArrowLeft } from "lucide-react";
import {
  addGroupOrderItemApi,
  deleteGroupOrderItemApi,
  getGroupOrderPublicApi,
} from "@/lib/api";
import { ALLERGENS, DIETS, type GroupOrderData } from "@/lib/types";

export default function GroupOrderPage() {
  const params = useParams<{ shareCode: string }>();
  const shareCode = String(params?.shareCode || "").toUpperCase();

  const [group, setGroup] = useState<GroupOrderData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  return (
    <div className="min-h-screen bg-[#090B10] px-4 py-8 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500">
              <Flame className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white">
                Group Order <span className="font-mono text-orange-400">#{shareCode}</span>
              </h1>
              <p className="text-xs text-zinc-400">
                Add your dishes below — the host will merge safe items and place one order.
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Genie
          </Link>
        </div>

        {loading && <p className="text-sm text-zinc-400">Loading group order...</p>}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </div>
        )}

        {group && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left: participant form + menu */}
            <div className="space-y-5 lg:col-span-2">
              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-white">{group.restaurant.name}</h2>
                    <p className="text-xs text-zinc-400">
                      {group.restaurant.cuisine} · {group.restaurant.city} · ⭐{" "}
                      {group.restaurant.rating}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                    {group.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-400">{group.restaurant.description}</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#121620] p-5 space-y-4">
                <h3 className="text-sm font-bold text-white">Your Details</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    placeholder="Your name (e.g., Priya)"
                    className="rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
                  />
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional note (e.g., extra spicy)"
                    className="rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      onClick={() => setDiet(d.value)}
                      className={`rounded-xl border px-3 py-1 text-xs font-medium ${
                        diet === d.value
                          ? "border-emerald-500/70 bg-emerald-500/20 text-emerald-200"
                          : "border-white/10 bg-white/5 text-zinc-400"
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
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                        allergens.includes(a.key)
                          ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                          : "border-white/10 bg-white/5 text-zinc-400"
                      }`}
                    >
                      {allergens.includes(a.key) ? `No ${a.label}` : a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {group.menu.map((dish) => (
                  <div
                    key={dish.id}
                    className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#121620] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-white">{dish.name}</h4>
                        <span className="font-mono text-sm font-bold text-orange-300">
                          ₹{dish.price}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium uppercase ${
                            dish.veg_type === "veg"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : dish.veg_type === "egg"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {dish.veg_type}
                        </span>
                        {dish.jain_friendly && (
                          <span className="rounded-full bg-lime-500/15 px-2 py-0.5 text-lime-300">
                            Jain
                          </span>
                        )}
                        <span className="rounded-full bg-white/5 px-2 py-0.5 text-zinc-400">
                          Spice {dish.spice_level}/5
                        </span>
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
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-orange-500/20 py-2 text-xs font-semibold text-orange-200 transition hover:bg-orange-500 hover:text-white disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {busyDishId === dish.id ? "Adding..." : "Add to Group"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: live group basket */}
            <div className="h-fit rounded-2xl border border-white/10 bg-[#121620] p-5 lg:sticky lg:top-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-orange-400" />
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
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-[#0B0D12] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {it.quantity}x {it.dish_name}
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

              <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-200/90">
                Note: For safety, when the host clicks Merge, any dish conflicting with the
                host&apos;s allergens or diet is strictly blocked.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
