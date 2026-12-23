"use client";

import { useState, useEffect } from "react";
import { ShieldCheck, X, Sparkles, MapPin, Wallet, AlertTriangle } from "lucide-react";
import { loginApi, signupApi, updateProfileApi } from "@/lib/api";
import { ALLERGENS, CITIES, DIETS, type UserProfile } from "@/lib/types";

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

  const toggleAllergen = (alg: string) => {
    setAllergens((prev) =>
      prev.includes(alg) ? prev.filter((a) => a !== alg) : [...prev, alg]
    );
  };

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
          name: name || "Foodie",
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#121620] p-6 shadow-2xl">
        {currentUser && (
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 shadow-lg shadow-orange-500/20">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">
              {isProfile ? "Safety & Delivery Profile" : "Welcome to Twiggy Genie"}
            </h2>
            <p className="text-xs text-zinc-400">
              {isProfile
                ? "Diet, allergen, and budget guardrails are enforced server-side on every MCP call."
                : "Sign in to start ordering safely over our Remote MCP Server."}
            </p>
          </div>
        </div>

        {!isProfile && (
          <div className="mb-4 grid grid-cols-2 rounded-xl bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                tab === "login"
                  ? "bg-orange-500 text-white shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("signup");
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-medium transition ${
                tab === "signup"
                  ? "bg-orange-500 text-white shadow"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isProfile && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {(isProfile || tab === "signup") && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-300">
                    <MapPin className="h-3.5 w-3.5 text-orange-400" /> City
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white focus:border-orange-500 focus:outline-none"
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
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Delivery Address (optional — defaults to city center)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, area, landmark"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0D12] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Dietary Preference (Hard Guardrail)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {DIETS.map((d) => (
                    <button
                      type="button"
                      key={d.value}
                      onClick={() => setDiet(d.value)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                        diet === d.value
                          ? "border-emerald-500/80 bg-emerald-500/20 text-emerald-300"
                          : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/25"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1 text-xs font-medium text-zinc-300">
                  <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                  Allergens to Strictly Block
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGENS.map((a) => {
                    const active = allergens.includes(a.key);
                    return (
                      <button
                        type="button"
                        key={a.key}
                        onClick={() => toggleAllergen(a.key)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? "border-rose-500/70 bg-rose-500/20 text-rose-200"
                            : "border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {active ? `✕ ${a.label}` : a.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-300">
                  <span className="flex items-center gap-1">
                    <Wallet className="h-3.5 w-3.5 text-amber-400" /> Default Meal Budget
                  </span>
                  <span className="font-mono text-amber-300">₹{budget}</span>
                </label>
                <input
                  type="range"
                  min={150}
                  max={3000}
                  step={50}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full accent-orange-500"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 transition hover:brightness-110 disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : isProfile
                ? "Save Safety Profile"
                : tab === "login"
                  ? "Sign In"
                  : "Create Guardrailed Account"}
          </button>

          {!isProfile && (
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Instant Demo Account (Bengaluru · Veg · No Peanut · ₹500)
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
