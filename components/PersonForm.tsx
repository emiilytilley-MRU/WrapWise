"use client";

import { useState } from "react";
import ChipInput from "@/components/ChipInput";
import InfoTip from "@/components/InfoTip";
import { AGE_RANGES, GENDERS, RELATIONSHIPS, allOccasions, detailsFor } from "@/lib/occasions";
import { formatDay, isHoliday, isYearly, nextOccasionDate } from "@/lib/dates";
import type { Person } from "@/lib/types";

export type PersonValues = {
  name: string;
  relationship: string;
  relationship_detail: string;
  age_range: string;
  gender: string;
  budget: string;
  interests: string[];
  dislikes: string[];
  occasion_budgets: Record<string, string>;
  occasion_dates: Record<string, string>;
  occasion_lead: Record<string, string>;
  occasion_yearly: Record<string, boolean>;
  occasion_wrap: Record<string, number>; // set from the profile page, kept as-is here
  custom_occasions: string[];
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
  const yearly: Record<string, boolean> = {};
  const wrap: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.occasion_settings ?? {})) {
    if (v.wrap) wrap[k] = v.wrap;
    if (v.date) dates[k] = v.date;
    if (v.leadDays !== undefined) lead[k] = String(v.leadDays);
    if (v.yearly) yearly[k] = true;
  }
  return {
    name: p.name,
    relationship: p.relationship,
    relationship_detail: p.relationship_detail ?? "",
    age_range: p.age_range ?? "",
    gender: p.gender ?? "",
    budget: p.budget !== null ? String(p.budget) : "",
    interests: splitList(p.interests),
    dislikes: splitList(p.dislikes),
    occasion_budgets: occasionBudgets,
    occasion_dates: dates,
    occasion_lead: lead,
    occasion_yearly: yearly,
    occasion_wrap: wrap,
    custom_occasions: p.custom_occasions ?? [],
  };
}

// Turns the form into the shape the database expects
export function toPersonRow(v: PersonValues) {
  const all = allOccasions(v.relationship, v.custom_occasions, v.relationship_detail);
  const occasionBudgets: Record<string, number> = {};
  for (const o of all) {
    const amount = v.occasion_budgets[o];
    if (amount && Number(amount) > 0) occasionBudgets[o] = Number(amount);
  }
  const settings: Record<string, { date?: string; leadDays?: number; yearly?: boolean; wrap?: number }> = {};
  for (const o of all) {
    const date = !isHoliday(o) ? v.occasion_dates[o] : undefined;
    const lead = v.occasion_lead[o];
    const entry: { date?: string; leadDays?: number; yearly?: boolean; wrap?: number } = {};
    if (v.occasion_wrap?.[o]) entry.wrap = v.occasion_wrap[o];
    if (date) entry.date = date;
    if (lead && Number(lead) > 0) entry.leadDays = Math.round(Number(lead));
    if (v.custom_occasions.includes(o) && v.occasion_yearly[o]) entry.yearly = true;
    if (Object.keys(entry).length > 0) settings[o] = entry;
  }
  return {
    name: v.name.trim(),
    relationship: v.relationship,
    relationship_detail: v.relationship_detail || null,
    age_range: v.age_range || null,
    gender: v.gender || null,
    budget: v.budget ? Number(v.budget) : null,
    interests: v.interests.join(", ") || null,
    dislikes: v.dislikes.join(", ") || null,
    occasion_budgets: occasionBudgets,
    occasion_settings: settings,
    custom_occasions: v.custom_occasions,
  };
}

const EMPTY: PersonValues = {
  name: "",
  relationship: "Friend",
  relationship_detail: "",
  age_range: "",
  gender: "",
  budget: "",
  interests: [],
  dislikes: [],
  occasion_budgets: {},
  occasion_dates: {},
  occasion_lead: {},
  occasion_yearly: {},
  occasion_wrap: {},
  custom_occasions: [],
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
  const [newOccasion, setNewOccasion] = useState("");

  function addCustomOccasion() {
    const name = newOccasion.trim().replace(/\s+/g, " ");
    if (!name) return;
    const exists = allOccasions(v.relationship, v.custom_occasions, v.relationship_detail).some((o) => o.toLowerCase() === name.toLowerCase());
    if (!exists) setV((prev) => ({ ...prev, custom_occasions: [...prev.custom_occasions, name] }));
    setNewOccasion("");
  }

  function removeCustomOccasion(name: string) {
    setV((prev) => ({ ...prev, custom_occasions: prev.custom_occasions.filter((c) => c !== name) }));
  }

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
          <InfoTip label="About relationship">
            Sets the style of gift. Partners get more personal or romantic ideas, family warm and practical ones, and
            coworkers stay professional (no clothing or beauty). The second list is optional: picking Mom or Brother,
            for example, fine-tunes the gifts and decides which occasions are listed (like Mother&apos;s Day).
          </InfoTip>
          <div className="flex gap-2">
            <select
              className={inputClass}
              value={v.relationship}
              aria-label="Relationship"
              onChange={(e) => {
                const relationship = e.target.value;
                // Keep the detail only if it still fits the new category
                setV((prev) => ({
                  ...prev,
                  relationship,
                  relationship_detail: detailsFor(relationship).includes(prev.relationship_detail)
                    ? prev.relationship_detail
                    : "",
                }));
              }}
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {detailsFor(v.relationship).length > 0 && (
              <select
                className={inputClass}
                value={v.relationship_detail}
                aria-label={`Which ${v.relationship.toLowerCase()}`}
                onChange={(e) => update("relationship_detail", e.target.value)}
              >
                <option value="">Specifically…</option>
                {detailsFor(v.relationship).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}
          </div>
        </label>

        <label className="block text-meta font-medium">
          Age range
          <InfoTip label="About age range">
            Keeps ideas age-appropriate. For example, adults are never shown kids&apos; products.
          </InfoTip>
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
          <InfoTip label="About gender">
            Used to skip clothing, accessories and grooming made for a different gender. Leave it as &quot;Not
            specified&quot; to get gender-neutral ideas.
          </InfoTip>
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
          <InfoTip label="About budget">
            The most you want to spend on one gift, in CAD. You can set a different budget for each occasion (for
            example more for a birthday) under Occasions when you edit the profile.
          </InfoTip>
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
          <InfoTip label="Tips for interests">
            <span className="block font-semibold">The most important part for good results.</span>
            Be specific: &quot;Edmonton Oilers&quot; or &quot;trail running&quot; works much better than
            &quot;sports&quot;. Aim for 3 to 6 interests. Each one becomes 1 or 2 gift ideas.
          </InfoTip>
          <ChipInput
            values={v.interests}
            onChange={(list) => update("interests", list)}
            placeholder="Type an interest and press Enter (e.g. hockey)"
          />
        </div>

        <div className="block text-meta font-medium sm:col-span-2">
          Dislikes (optional)
          <InfoTip label="About dislikes">
            Things they don&apos;t like or already have plenty of, such as &quot;scented candles&quot;,
            &quot;mugs&quot; or &quot;makeup&quot;. Gifts that match are left out.
          </InfoTip>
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
              <span>
                Need it by
                <InfoTip label="About need-by days">
                  How many days before the occasion you want the gift in hand. When time is short, WrapWise favours big
                  Canadian stores with in-store pickup and skips made-to-order gifts.
                </InfoTip>
              </span>
              <span>Budget</span>
            </div>
            {allOccasions(v.relationship, v.custom_occasions, v.relationship_detail).map((o) => {
              const holiday = isHoliday(o);
              const isCustom = v.custom_occasions.includes(o);
              const next = holiday ? nextOccasionDate(o, null) : null;
              return (
                <div
                  key={o}
                  className="grid gap-3 border-t border-line px-4 py-3 first:border-t-0 sm:grid-cols-[1.2fr_1.4fr_1fr_1fr] sm:items-center sm:first:border-t"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {o}
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => removeCustomOccasion(o)}
                        aria-label={`Remove ${o}`}
                        className="text-muted hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </span>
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
                      {isCustom ? (
                        <span className="mt-1 flex items-center gap-2 text-muted">
                          <input
                            type="checkbox"
                            checked={Boolean(v.occasion_yearly[o])}
                            onChange={(e) => update("occasion_yearly", { ...v.occasion_yearly, [o]: e.target.checked })}
                          />
                          Repeats every year
                        </span>
                      ) : (
                        isYearly(o) && <span className="mt-1 block text-muted">Repeats every year</span>
                      )}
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
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              className="min-w-[220px] flex-1 rounded-lg border border-line bg-white px-3 py-2 text-ink outline-none focus:border-brand"
              placeholder="Add an occasion (e.g. Retirement, Housewarming)"
              value={newOccasion}
              onChange={(e) => setNewOccasion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomOccasion();
                }
              }}
            />
            <button
              type="button"
              onClick={addCustomOccasion}
              className="rounded-full border border-accent px-4 py-2 text-meta font-medium text-accent hover:bg-accent/5"
            >
              + Add occasion
            </button>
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
