"use client";

import { useState } from "react";

type Plan = {
  summary: string;
  categories: string[];
  searchTerms: string[];
  isElectronics: boolean;
  budgetMax: number;
};

// Occasion choices change based on the relationship
const OCCASIONS: Record<string, string[]> = {
  Partner: ["Birthday", "Christmas", "Valentine's Day", "Anniversary", "Just because"],
  Family: ["Birthday", "Christmas", "Mother's Day", "Father's Day", "Graduation", "Just because"],
  Friend: ["Birthday", "Christmas", "Graduation", "Just because"],
  Coworker: ["Christmas", "Birthday", "Thank you", "Farewell"],
  Other: ["Birthday", "Christmas", "Thank you", "Just because"],
};

export default function ProfilerButton({ person }: { person: Record<string, unknown> }) {
  const choices = OCCASIONS[person.relationship as string] ?? OCCASIONS.Other;
  const [occasion, setOccasion] = useState(choices[0]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setLoading(true);
    setError("");
    setPlan(null);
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

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-2">
        <select
          value={occasion}
          onChange={(e) => {
            setOccasion(e.target.value);
            setPlan(null);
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
        <div className="space-y-1 rounded bg-gray-100 p-3 text-sm text-black">
          <p>{plan.summary}</p>
          <p>Categories: {plan.categories.join(", ")}</p>
          <p>Search terms: {plan.searchTerms.join(", ")}</p>
          <p>Budget: up to ${plan.budgetMax}</p>
        </div>
      )}
    </div>
  );
}