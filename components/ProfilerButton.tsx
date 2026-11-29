"use client";

import { useState } from "react";

type Plan = {
  summary: string;
  categories: string[];
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  budgetMax: number;
};

type Product = {
  title: string;
  store: string;
  price: number | null;
  url: string;
  image: string | null;
};

type Bundle = { items: Product[]; total: number };

// Occasion choices change based on the relationship
const OCCASIONS: Record<string, string[]> = {
  Partner: ["Birthday", "Christmas", "Valentine's Day", "Anniversary", "Just because"],
  Family: ["Birthday", "Christmas", "Mother's Day", "Father's Day", "Graduation", "Just because"],
  Friend: ["Birthday", "Christmas", "Graduation", "Just because"],
  Coworker: ["Christmas", "Birthday", "Thank you", "Farewell"],
  Other: ["Birthday", "Christmas", "Thank you", "Just because"],
};

function ProductCard({ p }: { p: Product }) {
  return (
    <a
      href={p.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded border p-2 text-sm hover:bg-white/5"
    >
      {p.image && <img src={p.image} alt={p.title} className="mb-2 h-32 w-full rounded object-cover" />}
      <p className="font-semibold">{p.title}</p>
      <p className="text-gray-400">{p.store}</p>
      <p>{p.price !== null ? `$${p.price.toFixed(2)}` : "See price on site"}</p>
    </a>
  );
}

export default function ProfilerButton({ person }: { person: Record<string, unknown> }) {
  const choices = OCCASIONS[person.relationship as string] ?? OCCASIONS.Other;
  const [occasion, setOccasion] = useState(choices[0]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [products, setProducts] = useState<Product[] | null>(null);
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loading, setLoading] = useState(false);
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState("");

  function clearResults() {
    setProducts(null);
    setBundles([]);
  }

  async function run() {
    setLoading(true);
    setError("");
    setPlan(null);
    clearResults();
    const res = await fetch("/api/profiler", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...person, occasion }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) setError(data.error ?? "Something went wrong");
    else setPlan(data);
  }

  async function findGifts() {
    if (!plan) return;
    setFinding(true);
    setError("");
    clearResults();
    const res = await fetch("/api/scout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, interests: person.interests ?? "" }),
    });
    const data = await res.json();
    setFinding(false);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
    } else {
      setProducts(data.products ?? []);
      setBundles(data.bundles ?? []);
    }
  }

  const nothingFound = products !== null && products.length === 0 && bundles.length === 0;

  return (
    <div className="mt-3 space-y-3">
      <div className="flex items-center gap-2">
        <select
          value={occasion}
          onChange={(e) => {
            setOccasion(e.target.value);
            setPlan(null);
            clearResults();
          }}
          className="rounded border bg-transparent px-2 py-1 text-sm"
        >
          {choices.map((o) => (
            <option key={o} value={o} className="text-black">
              {o}
            </option>
          ))}
        </select>
        <button
          onClick={run}
          disabled={loading}
          className="rounded border px-3 py-1 text-sm disabled:opacity-50"
        >
          {loading ? "Thinking..." : "Plan gifts"}
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {plan && (
        <div className="space-y-2 rounded bg-gray-100 p-3 text-sm text-black">
          <p>{plan.summary}</p>
          <p>Categories: {plan.categories.join(", ")}</p>
          <p>Search terms: {plan.searchTerms.join(", ")}</p>
          <p>Budget: up to ${plan.budgetMax}</p>
          <button
            onClick={findGifts}
            disabled={finding}
            className="rounded bg-black px-3 py-1 text-white disabled:opacity-50"
          >
            {finding ? "Searching stores..." : "Find gifts"}
          </button>
        </div>
      )}

      {nothingFound && (
        <p className="text-sm">No matches yet. Try another occasion or add more interests.</p>
      )}

      {products && products.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Gift ideas</h3>
          <div className="grid grid-cols-2 gap-3">
            {products.map((p, i) => (
              <ProductCard key={`${p.url}-${i}`} p={p} />
            ))}
          </div>
        </div>
      )}

      {bundles.length > 0 && plan && (
        <div className="space-y-2">
          <h3 className="font-semibold">Gift pairs (both together under ${plan.budgetMax})</h3>
          {bundles.map((b, i) => (
            <div key={i} className="rounded border p-3">
              <div className="grid grid-cols-2 gap-3">
                {b.items.map((p, j) => (
                  <ProductCard key={`${p.url}-${j}`} p={p} />
                ))}
              </div>
              <p className="mt-2 text-sm font-semibold">Together: ${b.total.toFixed(2)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}