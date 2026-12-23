"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Plus, Trash2, ArrowLeft, Search } from "lucide-react";
import {
  addGroupOrderItemApi,
  deleteGroupOrderItemApi,
  getGroupOrderPublicApi,
} from "@/lib/api";
import { getCuisineImage } from "@/lib/cuisine";
import { ALLERGENS, DIETS, type GroupOrderData } from "@/lib/types";
import { DietMark, SpiceMeter } from "@/components/DietMark";
import { BrandMark } from "@/components/BrandMark";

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
      setError("Please enter your name first.");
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
      setFeedback(`Added ${dishName} for ${participantName.trim()}.`);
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
    <div className="min-h-screen bg-[#F4EFE6] text-[#16211A]">
      <header className="border-b border-[#16211A] bg-[#F4EFE6] px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <BrandMark />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#16211A] underline underline-offset-4 hover:text-[#B8472A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Return to Dispatch
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-8">
        <div className="border-b border-[#16211A] pb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#B8472A]">
            Shared Table Slip · #{shareCode}
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">
            Add your picks to the <em className="italic text-[#1D4331]">group ticket.</em>
          </h1>
        </div>

        {loading && <div className="h-44 animate-shimmer border border-[#D5CBB9]" />}

        {error && (
          <div className="border border-[#B8472A] bg-[#F6E7E2] px-4 py-3 font-mono text-[11px] text-[#B8472A]">
            {error}
          </div>
        )}
        {feedback && (
          <div className="border border-[#1D4331] bg-[#E6EEE9] px-4 py-3 font-mono text-[11px] text-[#1D4331]">
            {feedback}
          </div>
        )}

        {group && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <div className="grid grid-cols-1 overflow-hidden border border-[#16211A] bg-[#FFFDF9] sm:grid-cols-12">
                <img
                  src={getCuisineImage(group.restaurant.cuisine)}
                  alt={group.restaurant.cuisine}
                  className="h-40 w-full object-cover sm:col-span-5 sm:h-full"
                />
                <div className="p-5 sm:col-span-7">
                  <span className="bg-[#1D4331] px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-[#F4EFE6]">
                    {group.status}
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-bold">{group.restaurant.name}</h2>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#5A6258]">
                    {group.restaurant.cuisine} · {group.restaurant.city} · {group.restaurant.rating.toFixed(1)}
                  </p>
                  <p className="mt-2 text-xs text-[#5A6258]">{group.restaurant.description}</p>
                </div>
              </div>

              <div className="border border-[#D5CBB9] bg-[#FFFDF9] p-5 space-y-4">
                <h3 className="font-display text-lg font-bold">Your Details</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    placeholder="Your name (e.g., Priya)"
                    className="border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#16211A] focus:outline-none"
                  />
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Kitchen note (optional)"
                    className="border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm focus:border-[#16211A] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      onClick={() => setDiet(d.value)}
                      className={`border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                        diet === d.value
                          ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                          : "border-[#D5CBB9] bg-[#FAF7F2] text-[#5A6258]"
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
                      className={`border px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider ${
                        allergens.includes(a.key)
                          ? "border-[#B8472A] bg-[#B8472A] text-[#FFFDF9]"
                          : "border-[#D5CBB9] bg-[#FAF7F2] text-[#5A6258]"
                      }`}
                    >
                      {allergens.includes(a.key) ? `NO ${a.label}` : a.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A6258]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter menu..."
                  className="w-full border border-[#D5CBB9] bg-[#FFFDF9] py-2.5 pl-9 pr-3 text-sm focus:border-[#16211A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredMenu.map((dish) => {
                  const conflict = dish.allergens.some((a) => allergens.includes(a));
                  return (
                    <div
                      key={dish.id}
                      className={`flex flex-col justify-between border p-4 ${
                        conflict ? "border-[#B8472A]/45 bg-[#F6E7E2]/60" : "print-card"
                      }`}
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <DietMark vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
                            <h4 className="font-display text-base font-bold">{dish.name}</h4>
                          </div>
                          <span className="font-mono text-sm font-semibold">₹{dish.price}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-3 font-mono text-[9.5px] text-[#5A6258]">
                          <SpiceMeter level={dish.spice_level} />
                          <span>{dish.rating.toFixed(1)}</span>
                        </div>
                        {dish.allergens.length > 0 && (
                          <p className="mt-1.5 font-mono text-[9.5px] uppercase text-[#8A8374]">
                            Contains: {dish.allergens.join(", ")}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => handleAdd(dish.id, dish.name)}
                        disabled={busyDishId === dish.id || group.status !== "OPEN"}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 border border-[#16211A] bg-[#1D4331] py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F4EFE6] disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" /> {busyDishId === dish.id ? "Adding..." : "Add Pick"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Perforated Basket Summary */}
            <div className="h-fit lg:sticky lg:top-6">
              <div className="border border-b-0 border-[#16211A] bg-[#FFFDF9] p-5">
                <div className="flex items-baseline justify-between border-b border-dashed border-[#16211A]/30 pb-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5A6258]">
                    Group Ticket ({group.item_count})
                  </span>
                  <span className="font-mono text-base font-bold">₹{group.subtotal_inr}</span>
                </div>

                {group.items.length === 0 ? (
                  <p className="py-8 text-center font-display text-sm italic text-[#5A6258]">
                    No picks yet.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {group.items.map((it) => (
                      <div key={it.id} className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold">
                            {it.quantity}× {it.dish_name}
                          </p>
                          <p className="font-mono text-[10px] text-[#5A6258]">
                            {it.participant_name} · ₹{it.line_total_inr}
                          </p>
                        </div>
                        <button
                          onClick={() => handleRemove(it.id)}
                          className="p-1 text-[#5A6258] hover:text-[#B8472A]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <p className="mt-4 border-t border-dashed border-[#16211A]/25 pt-3 font-mono text-[9.5px] leading-relaxed text-[#5A6258]">
                  STRICT BLOCK ON MERGE: items conflicting with the host&apos;s allergens or diet
                  will be excluded automatically.
                </p>
              </div>
              <div className="ticket-edge -mt-px" aria-hidden="true" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
