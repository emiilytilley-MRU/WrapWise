"use client";

import { useState } from "react";
import ChipInput from "@/components/ChipInput";
import { AGE_RANGES, GENDERS, RELATIONSHIPS, occasionsFor } from "@/lib/occasions";
import { formatDay, isHoliday, isYearly, nextOccasionDate } from "@/lib/dates";
import type { Person } from "@/lib/types";

export type PersonValues = {
  name: string;
  relationship: string;
  age_range: string;
  gender: string;
  budget: string;
  interests: string[];
  dislikes: string[];
  occasion_budgets: Record<string, string>;
  occasion_dates: Record<string, string>;
  occasion_lead: Record<string, string>;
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
  const dates: Record<string, string> = {};
  const lead: Record<string, string> = {};
  for (const [k, v] of Object.entries(p.occasion_settings ?? {})) {
    if (v.date) dates[k] = v.date;
    if (v.leadDays !== undefined) lead[k] = String(v.leadDays);
  }
  return {
    name: p.name,
    relationship: p.relationship,
    age_range: p.age_range ?? "",
    gender: p.gender ?? "",
    budget: p.budget !== null ? String(p.budget) : "",
    interests: splitList(p.interests),
    dislikes: splitList(p.dislikes),
    occasion_budgets: occasionBudgets,
    occasion_dates: dates,
    occasion_lead: lead,
  };
}

// Turns the form into the shape the database expects
export function toPersonRow(v: PersonValues) {
  const occasionBudgets: Record<string, number> = {};
  for (const o of occasionsFor(v.relationship)) {
    const amount = v.occasion_budgets[o];
    if (amount && Number(amount) > 0) occasionBudgets[o] = Number(amount);
  }
  const settings: Record<string, { date?: string; leadDays?: number }> = {};
  for (const o of occasionsFor(v.relationship)) {
    const date = !isHoliday(o) ? v.occasion_dates[o] : undefined;
    const lead = v.occasion_lead[o];
    const entry: { date?: string; leadDays?: number } = {};
    if (date) entry.date = date;
    if (lead && Number(lead) > 0) entry.leadDays = Math.round(Number(lead));
    if (Object.keys(entry).length > 0) settings[o] = entry;
  }
  return {
    name: v.name.trim(),
    relationship: v.relationship,
    age_range: v.age_range || null,
    gender: v.gender || null,
    budget: v.budget ? Number(v.budget) : null,
    interests: v.interests.join(", ") || null,
    dislikes: v.dislikes.join(", ") || null,
    occasion_budgets: occasionBudgets,
    occasion_settings: settings,
  };
}

const EMPTY: PersonValues = {
  name: "",
  relationship: "Friend",
  age_range: "",
  gender: "",
  budget: "",
  interests: [],
  dislikes: [],
  occasion_budgets: {},
  occasion_dates: {},
  occasion_lead: {},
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
          Gender (optional)
          <select className={inputClass} value={v.gender} onChange={(e) => update("gender", e.target.value)}>
            <option value="">Not specified</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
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
        <div className="mt-8">
          <h3 className="text-subheading font-semibold">Occasions</h3>
          <p className="text-meta text-muted">
            Add dates so WrapWise can remind you, and say how early you need the gift. Leave a budget blank to use the
            usual budget.
          </p>
          <div className="mt-4 overflow-hidden rounded-xl border border-line">
            <div className="hidden grid-cols-[1.2fr_1.4fr_1fr_1fr] gap-3 bg-paper px-4 py-2 text-meta font-semibold text-muted sm:grid">
              <span>Occasion</span>
              <span>Date</span>
              <span>Need it by</span>
              <span>Budget</span>
            </div>
            {occasionsFor(v.relationship).map((o) => {
              const holiday = isHoliday(o);
              const next = holiday ? nextOccasionDate(o, null) : null;
              return (
                <div
                  key={o}
                  className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[1.2fr_1.4fr_1fr_1fr] sm:items-center sm:first:border-t"
                >
                  <span className="font-medium">{o}</span>
                  {holiday ? (
                    <span className="text-meta text-muted">{next ? formatDay(next) : ""} (set automatically)</span>
                  ) : (
                    <label className="text-meta">
                      <span className="sm:hidden">Date </span>
                      <input
                        type="date"
                        className={inputClass}
                        value={v.occasion_dates[o] ?? ""}
                        onChange={(e) => update("occasion_dates", { ...v.occasion_dates, [o]: e.target.value })}
                      />
                      {isYearly(o) && <span className="mt-1 block text-muted">Repeats every year</span>}
                    </label>
                  )}
                  <label className="flex items-center gap-2 text-meta">
                    <input
                      type="number"
                      min="0"
                      max="60"
                      className={`${inputClass} w-20`}
                      placeholder="0"
                      value={v.occasion_lead[o] ?? ""}
                      onChange={(e) => update("occasion_lead", { ...v.occasion_lead, [o]: e.target.value })}
                    />
                    <span className="whitespace-nowrap text-muted">days before</span>
                  </label>
                  <label className="text-meta">
                    <span className="sm:hidden">Budget </span>
                    <input
                      type="number"
                      min="0"
                      className={inputClass}
                      placeholder={v.budget ? `$${v.budget}` : "$"}
                      value={v.occasion_budgets[o] ?? ""}
                      onChange={(e) => update("occasion_budgets", { ...v.occasion_budgets, [o]: e.target.value })}
                    />
                  </label>
                </div>
              );
            })}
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
