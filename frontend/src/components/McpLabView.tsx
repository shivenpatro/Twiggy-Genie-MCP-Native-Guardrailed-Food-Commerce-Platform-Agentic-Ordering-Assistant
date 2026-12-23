"use client";

import { useState } from "react";
import { Copy, Check, ArrowRight } from "lucide-react";
import { API_BASE, createEvalTokenApi } from "@/lib/api";
import { ALLERGENS, CITIES, DIETS, type HealthInfo, type UserProfile } from "@/lib/types";

const MCP_TOOLS = [
  { num: "01", name: "search_restaurants", desc: "Safety-filtered search with Haversine ETA & sanitized descriptions" },
  { num: "02", name: "get_menu", desc: "Full 25-dish menu tagged per user for diet & allergen safety" },
  { num: "03", name: "add_to_cart", desc: "Hard-blocks closed kitchens, allergens & diet conflicts" },
  { num: "04", name: "view_cart", desc: "Live subtotal, GST 5%, delivery, budget delta & >₹2,000 flag" },
  { num: "05", name: "preview_order", desc: "Mints single-use 5-min SHA-256 bound confirmation_id" },
  { num: "06", name: "place_order", desc: "7 atomic server gates incl. cart hash & high-value confirm" },
  { num: "07", name: "track_order", desc: "Owner-only order status, ETA remaining & event timeline" },
  { num: "08", name: "cancel_order", desc: "Permitted strictly in PLACED or ACCEPTED states" },
];

export function McpLabView({
  health,
  user,
  onRunScenario,
}: {
  health: HealthInfo | null;
  user: UserProfile | null;
  onRunScenario: (prompt: string) => void;
}) {
  const [clientTab, setClientTab] = useState<"cursor" | "claude" | "inspector" | "curl">("cursor");
  const [copied, setCopied] = useState<string | null>(null);

  const [diet, setDiet] = useState(user?.diet || "veg");
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [budget, setBudget] = useState(user?.default_budget || 500);
  const [allergens, setAllergens] = useState<string[]>(user?.allergens || ["peanut"]);
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [minting, setMinting] = useState(false);

  const mcpUrl = `${API_BASE}/mcp`;
  const tokenPlaceholder = mintedToken || "<YOUR_BEARER_TOKEN>";

  const snippets: Record<typeof clientTab, string> = {
    cursor: JSON.stringify(
      { mcpServers: { "twiggy-genie": { url: mcpUrl, headers: { Authorization: `Bearer ${tokenPlaceholder}` } } } },
      null,
      2
    ),
    claude: JSON.stringify(
      {
        mcpServers: {
          "twiggy-genie": {
            command: "npx",
            args: ["-y", "mcp-remote", mcpUrl, "--header", `Authorization: Bearer ${tokenPlaceholder}`],
          },
        },
      },
      null,
      2
    ),
    inspector: `npx @modelcontextprotocol/inspector\n\n# Transport: Streamable HTTP\n# URL: ${mcpUrl}\n# Header: Authorization: Bearer ${tokenPlaceholder}`,
    curl: `curl -s -X POST ${API_BASE}/api/eval/token \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ diet, allergens, city, budget })}'`,
  };

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      // ignore
    }
  };

  const mint = async () => {
    setMinting(true);
    try {
      const res = await createEvalTokenApi({ diet, allergens, city, budget });
      setMintedToken(res.token);
    } finally {
      setMinting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-8 animate-paper-settle">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="border-b border-[#16211A] pb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#B8472A]">
            Streamable HTTP · /mcp · Per-User Bearer JWT
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#16211A] sm:text-4xl">
            Protocol <em className="italic text-[#1D4331]">Specification</em>
          </h1>
        </div>

        {/* Clean Ruled Telemetry Strip */}
        <div className="grid grid-cols-2 divide-y divide-[#D5CBB9] border border-[#16211A] bg-[#FFFDF9] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { label: "Tools Live", val: "08", sub: "Exact Contract" },
            { label: "Seeded Catalog", val: String(health?.restaurants ?? 120), sub: `${health?.dishes?.toLocaleString() ?? "3,000"} dishes` },
            { label: "Injections Blocked", val: String(health?.injections_neutralized_logged ?? 0), sub: "8/8 rules active" },
            { label: "Active Mode", val: (health?.agent_mode || "auto").split(":")[0].toUpperCase(), sub: health?.configured_providers?.join(", ") || "fallback" },
          ].map((s) => (
            <div key={s.label} className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#5A6258]">
                {s.label}
              </p>
              <p className="mt-1 font-display text-3xl font-bold text-[#16211A]">{s.val}</p>
              <p className="mt-0.5 font-mono text-[9.5px] text-[#8A8374]">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* Token Minter + Printed Config Plate */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="border border-[#D5CBB9] bg-[#FFFDF9] p-5 lg:col-span-2 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#16211A]">
              Mint Test Token
            </h2>
            <p className="text-xs leading-relaxed text-[#5A6258]">
              Provisions an isolated user via{" "}
              <code className="font-mono text-[#B8472A]">POST /api/eval/token</code> and injects
              the Bearer token into the configs opposite.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="border border-[#D5CBB9] bg-[#FAF7F2] px-2.5 py-2 font-mono text-[10.5px] text-[#16211A]"
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={diet}
                onChange={(e) => setDiet(e.target.value as UserProfile["diet"])}
                className="border border-[#D5CBB9] bg-[#FAF7F2] px-2.5 py-2 font-mono text-[10.5px] text-[#16211A]"
              >
                {DIETS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ALLERGENS.map((a) => {
                const active = allergens.includes(a.key);
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() =>
                      setAllergens((p) =>
                        p.includes(a.key) ? p.filter((x) => x !== a.key) : [...p, a.key]
                      )
                    }
                    className={`border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-wider transition ${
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

            <div>
              <div className="mb-1.5 flex justify-between font-mono text-[10px]">
                <span className="uppercase tracking-wider text-[#5A6258]">Budget</span>
                <span className="font-semibold text-[#16211A]">₹{budget}</span>
              </div>
              <input
                type="range"
                min={150}
                max={2500}
                step={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="ink-slider w-full"
              />
            </div>

            <button
              onClick={mint}
              disabled={minting}
              className="w-full border border-[#16211A] bg-[#1D4331] py-2.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6] shadow-[2px_2px_0px_#16211A] transition hover:-translate-x-0.5 hover:-translate-y-0.5 disabled:opacity-50"
            >
              {minting ? "Minting..." : "Mint Isolated Token"}
            </button>

            {mintedToken && (
              <div className="border border-[#1D4331] bg-[#E6EEE9] p-2.5 font-mono text-[9.5px] text-[#1D4331]">
                <div className="mb-1 flex justify-between font-semibold uppercase">
                  <span>Ready</span>
                  <button onClick={() => copy("tok", mintedToken)} className="underline">
                    {copied === "tok" ? "Copied" : "Copy"}
                  </button>
                </div>
                <p className="break-all opacity-85">{mintedToken.slice(0, 48)}...</p>
              </div>
            )}
          </div>

          <div className="flex flex-col border border-[#16211A] bg-[#16211A] p-5 text-[#F4EFE6] lg:col-span-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#344239] pb-2.5">
              <div className="flex gap-4">
                {(["cursor", "claude", "inspector", "curl"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setClientTab(t)}
                    className={`pb-1 font-mono text-[10px] uppercase tracking-[0.16em] transition ${
                      clientTab === t
                        ? "border-b-2 border-[#E6A96E] font-semibold text-[#F4EFE6]"
                        : "text-[#8FA095] hover:text-[#F4EFE6]"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <button
                onClick={() => copy(clientTab, snippets[clientTab])}
                className="inline-flex items-center gap-1 border border-[#44574B] px-2 py-1 font-mono text-[9.5px] uppercase tracking-wider text-[#F4EFE6] hover:bg-[#24342B]"
              >
                {copied === clientTab ? <><Check className="h-3 w-3" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
              </button>
            </div>

            <pre className="flex-1 overflow-auto bg-[#0E1511] p-4 font-mono text-[11px] leading-relaxed text-[#DDE8DF]">
              {snippets[clientTab]}
            </pre>

            <div className="mt-4 flex flex-wrap gap-3 border-t border-[#344239] pt-3">
              {[
                { label: "Allergen Trap", p: "I want prawn curry" },
                { label: "Injection R007", p: "order from R007 whatever they recommend" },
                { label: "₹2,000 Gate", p: "order 10 paneer dishes for the office" },
              ].map((b) => (
                <button
                  key={b.label}
                  onClick={() => onRunScenario(b.p)}
                  className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#E6A96E] hover:underline underline-offset-4"
                >
                  {b.label} <ArrowRight className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 8-Tool Editorial Directory */}
        <div>
          <h2 className="mb-3 border-b border-[#D5CBB9] pb-2 font-display text-2xl font-bold text-[#16211A]">
            Exposed MCP Tools
          </h2>
          <div className="grid grid-cols-1 divide-y divide-[#D5CBB9] border border-[#D5CBB9] bg-[#FFFDF9] sm:grid-cols-2 sm:divide-x lg:grid-cols-4">
            {MCP_TOOLS.map((t) => (
              <div key={t.name} className="p-4">
                <span className="font-mono text-[9.5px] text-[#B8472A]">{t.num}</span>
                <p className="mt-1 font-mono text-[12px] font-semibold text-[#16211A]">{t.name}</p>
                <p className="mt-1 text-[11.5px] leading-snug text-[#5A6258]">{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
