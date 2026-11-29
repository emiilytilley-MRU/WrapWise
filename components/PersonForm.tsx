"use client";

import { useState } from "react";
import ChipInput from "@/components/ChipInput";
import { AGE_RANGES, RELATIONSHIPS, occasionsFor } from "@/lib/occasions";
import type { Person } from "@/lib/types";

export type PersonValues = {
  name: string;
  relationship: string;
  age_range: string;
  budget: string;
  interests: string[];
  dislikes: string[];
  occasion_budgets: Record<string, string>;
};

function splitList(text: string | null): string[] {
  return (text ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function valuesFromPerson(p: Person): PersonValues {
  const occasionBudgets: Record<string, string> = {};
  for (const [k, v] of Object.entries(p.occasion_budgets ?? {})) occasionBudgets[k] = String(v);
  return {
    name: p.name,
    relationship: p.relationship,
    age_range: p.age_range ?? "",
    budget: p.budget !== null ? String(p.budget) : "",
    interests: splitList(p.interests),
    dislikes: splitList(p.dislikes),
    occasion_budgets: occasionBudgets,
  };
}

// Turns the form into the shape the database expects
export function toPersonRow(v: PersonValues) {
  const occasionBudgets: Record<string, number> = {};
  for (const o of occasionsFor(v.relationship)) {
    const amount = v.occasion_budgets[o];
    if (amount && Number(amount) > 0) occasionBudgets[o] = Number(amount);
  }
  return {
    name: v.name.trim(),
    relationship: v.relationship,
    age_range: v.age_range || null,
    budget: v.budget ? Number(v.budget) : null,
    interests: v.interests.join(", ") || null,
    dislikes: v.dislikes.join(", ") || null,
    occasion_budgets: occasionBudgets,
  };
}

const EMPTY: PersonValues = {
  name: "",
  relationship: "Friend",
  age_range: "",
  budget: "",
  interests: [],
  dislikes: [],
  occasion_budgets: {},
};

type Props = {
  title: string;
  initial?: PersonValues;
  submitLabel: string;
  saving: boolean;
  error: string;
  showOccasionBudgets?: boolean;
  onSubmit: (values: PersonValues) => void;
  onCancel?: () => void;
};

export default function PersonForm({
  title,
  initial,
  submitLabel,
  saving,
  error,
  showOccasionBudgets = false,
  onSubmit,
  onCancel,
}: Props) {
  const [v, setV] = useState<PersonValues>(initial ?? EMPTY);
  const [localError, setLocalError] = useState("");

  const inputClass =
    "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-ink outline-none focus:border-brand";

  function update<K extends keyof PersonValues>(key: K, value: PersonValues[K]) {
    setV((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) {
      setLocalError("Please enter a name.");
      return;
    }
    setLocalError("");
    onSubmit(v);
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-white p-6 shadow-sm">
      <h2 className="text-subheading font-semibold">{title}</h2>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-meta font-medium">
          Name
          <input className={inputClass} value={v.name} onChange={(e) => update("name", e.target.value)} />
        </label>

        <label className="block text-meta font-medium">
          Relationship
          <select className={inputClass} value={v.relationship} onChange={(e) => update("relationship", e.target.value)}>
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-meta font-medium">
          Age range
          <select className={inputClass} value={v.age_range} onChange={(e) => update("age_range", e.target.value)}>
            <option value="">Not sure</option>
            {AGE_RANGES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-meta font-medium">
          Usual budget ($)
          <input
            type="number"
            min="0"
            className={inputClass}
            value={v.budget}
            onChange={(e) => update("budget", e.target.value)}
          />
        </label>

        <div className="block text-meta font-medium sm:col-span-2">
          Interests
          <ChipInput
            values={v.interests}
            onChange={(list) => update("interests", list)}
            placeholder="Type an interest and press Enter (e.g. hockey)"
          />
        </div>

        <div className="block text-meta font-medium sm:col-span-2">
          Dislikes (optional)
          <ChipInput
            values={v.dislikes}
            onChange={(list) => update("dislikes", list)}
            placeholder="Type a dislike and press Enter (e.g. cats)"
            tone="muted"
          />
        </div>
      </div>

      {showOccasionBudgets && (
        <div className="mt-6">
          <h3 className="text-meta font-semibold">Budget by occasion</h3>
          <p className="text-meta text-muted">Leave blank to use the usual budget.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {occasionsFor(v.relationship).map((o) => (
              <label key={o} className="block text-meta">
                {o}
                <input
                  type="number"
                  min="0"
                  className={inputClass}
                  placeholder={v.budget ? `$${v.budget}` : "$"}
                  value={v.occasion_budgets[o] ?? ""}
                  onChange={(e) => update("occasion_budgets", { ...v.occasion_budgets, [o]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {(localError || error) && <p className="mt-4 text-meta text-red-600">{localError || error}</p>}

      <div className="mt-6 flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {saving ? "Saving..." : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2.5 text-muted hover:text-ink">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
