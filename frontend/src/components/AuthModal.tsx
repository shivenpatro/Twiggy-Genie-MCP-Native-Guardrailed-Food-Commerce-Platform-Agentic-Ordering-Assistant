"use client";

import { useState, useEffect } from "react";
import { X, ArrowRight } from "lucide-react";
import { loginApi, signupApi, updateProfileApi } from "@/lib/api";
import { ALLERGENS, CITIES, DIETS, type UserProfile } from "@/lib/types";
import { BrandMark } from "./BrandMark";

interface AuthModalProps {
  open: boolean;
  mode: "auth" | "profile";
  currentUser: UserProfile | null;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
  onProfileUpdated: (user: UserProfile) => void;
}

export function AuthModal({
  open,
  mode,
  currentUser,
  onClose,
  onAuthenticated,
  onProfileUpdated,
}: AuthModalProps) {
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<UserProfile["diet"]>("veg");
  const [allergens, setAllergens] = useState<string[]>(["peanut"]);
  const [budget, setBudget] = useState<number>(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "profile" && currentUser) {
      setName(currentUser.name);
      setCity(currentUser.city);
      setAddress(currentUser.address);
      setDiet(currentUser.diet);
      setAllergens(currentUser.allergens || []);
      setBudget(currentUser.default_budget || 500);
      setError(null);
    }
  }, [mode, currentUser, open]);

  if (!open) return null;

  const toggleAllergen = (alg: string) =>
    setAllergens((prev) =>
      prev.includes(alg) ? prev.filter((a) => a !== alg) : [...prev, alg]
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === "profile") {
        const updated = await updateProfileApi({
          name,
          city,
          address,
          diet,
          allergens,
          default_budget: budget,
        });
        onProfileUpdated(updated);
        onClose();
      } else if (tab === "login") {
        const res = await loginApi({ email, password });
        onAuthenticated(res.token, res.user);
        onClose();
      } else {
        const res = await signupApi({
          email,
          password,
          name: name || "Guest",
          city,
          address,
          diet,
          allergens,
          default_budget: budget,
        });
        onAuthenticated(res.token, res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await loginApi({
        email: "demo@twiggy.in",
        password: "TwiggyDemo@2026",
      });
      onAuthenticated(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login unavailable");
    } finally {
      setLoading(false);
    }
  };

  const isProfile = mode === "profile";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#16211A]/65 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-lg border border-[#16211A] bg-[#FFFDF9] shadow-[8px_8px_0px_#16211A] animate-ticket-slide">
        {currentUser && (
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-4 top-4 p-1.5 text-[#5A6258] hover:text-[#16211A]"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="border-b border-dashed border-[#16211A]/30 px-6 py-5">
          {!isProfile ? (
            <BrandMark />
          ) : (
            <div>
              <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#B8472A]">
                Member Guardrails
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#16211A]">
                Dietary &amp; Delivery Rules
              </h2>
            </div>
          )}
        </div>

        <div className="p-6">
          {!isProfile && (
            <div className="mb-5 flex gap-6 border-b border-[#D5CBB9]">
              {(["login", "signup"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTab(t);
                    setError(null);
                  }}
                  className={`pb-2 font-mono text-[10.5px] uppercase tracking-[0.16em] transition ${
                    tab === t
                      ? "border-b-2 border-[#1D4331] font-semibold text-[#16211A]"
                      : "text-[#5A6258] hover:text-[#16211A]"
                  }`}
                >
                  {t === "login" ? "Sign In" : "Register"}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isProfile && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                    Email
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm text-[#16211A] focus:border-[#16211A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                    Password
                  </label>
                  <input
                    type="password"
                    autoComplete={tab === "login" ? "current-password" : "new-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm text-[#16211A] focus:border-[#16211A] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {(isProfile || tab === "signup") && (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                      Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm text-[#16211A] focus:border-[#16211A] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                      City
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm text-[#16211A] focus:border-[#16211A] focus:outline-none"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                    Delivery Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street & area (optional)"
                    className="w-full border border-[#D5CBB9] bg-[#FAF7F2] px-3 py-2 text-sm text-[#16211A] focus:border-[#16211A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                    Diet Rule
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {DIETS.map((d) => (
                      <button
                        type="button"
                        key={d.value}
                        onClick={() => setDiet(d.value)}
                        className={`border py-2 font-mono text-[10px] font-semibold uppercase tracking-wider transition ${
                          diet === d.value
                            ? "border-[#16211A] bg-[#1D4331] text-[#F4EFE6]"
                            : "border-[#D5CBB9] bg-[#FAF7F2] text-[#5A6258]"
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-[9.5px] uppercase tracking-wider text-[#5A6258]">
                    Allergens to Block
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => {
                      const active = allergens.includes(a.key);
                      return (
                        <button
                          type="button"
                          key={a.key}
                          onClick={() => toggleAllergen(a.key)}
                          className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition ${
                            active
                              ? "border-[#B8472A] bg-[#B8472A] text-[#FFFDF9]"
                              : "border-[#D5CBB9] bg-[#FAF7F2] text-[#5A6258]"
                          }`}
                        >
                          {active ? `NO ${a.label}` : a.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between font-mono text-[10px]">
                    <span className="uppercase tracking-wider text-[#5A6258]">Default Budget</span>
                    <span className="font-semibold text-[#16211A]">₹{budget}</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={3000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="ink-slider w-full"
                  />
                </div>
              </>
            )}

            {error && (
              <p className="border border-[#B8472A] bg-[#F6E7E2] px-3 py-2 font-mono text-[10.5px] text-[#B8472A]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 border border-[#16211A] bg-[#1D4331] py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6] shadow-[3px_3px_0px_#16211A] transition hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50"
            >
              {loading
                ? "Please wait..."
                : isProfile
                  ? "Save Rules"
                  : tab === "login"
                    ? "Enter Dispatch"
                    : "Create Account"}
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>

            {!isProfile && (
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading}
                className="w-full border border-[#D5CBB9] bg-[#FAF7F2] py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#16211A] transition hover:border-[#16211A]"
              >
                Use Demo Guest (Bengaluru · Veg · No Peanut · ₹500)
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
