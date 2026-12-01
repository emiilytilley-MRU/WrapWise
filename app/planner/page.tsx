"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import CartLoader from "@/components/CartLoader";
import InfoTip from "@/components/InfoTip";
import { WRAP_PRESETS } from "@/components/Wrapping";
import { allOccasions, relationshipLabel } from "@/lib/occasions";
import { nextOccasionDate } from "@/lib/dates";
import type { KeptGift, Person, SeasonPlan } from "@/lib/types";

const supabase = createClient();

const OCCASION_CHOICES = ["Christmas", "Valentine's Day", "Mother's Day", "Father's Day"];
const CUSTOM = "__custom__";
const MIN_GIFT = 5;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// The year a plan is for: the next time the occasion happens (this year for custom occasions)
function yearFor(occasion: string) {
  return nextOccasionDate(occasion, null)?.getFullYear() ?? new Date().getFullYear();
}

// Does this occasion normally apply to this person? (used to pre-tick people)
function fits(person: Person, occasion: string, custom: boolean) {
  if (custom) return true;
  return allOccasions(person.relationship, person.custom_occasions, person.relationship_detail).includes(occasion);
}

function Step({ n, title, children, tip }: { n: number; title: string; children: React.ReactNode; tip?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <h2 className="flex items-center gap-3 text-subheading font-semibold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-meta font-semibold text-white">
          {n}
        </span>
        {title}
        {tip}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function PlannerPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [plans, setPlans] = useState<SeasonPlan[]>([]);
  const [kept, setKept] = useState<KeptGift[]>([]);
  const [now, setNow] = useState(0); // set once the data loads (for "spent this year")

  // The plan being edited
  const [planId, setPlanId] = useState<string | null>(null);
  const [choice, setChoice] = useState("Christmas");
  const [customName, setCustomName] = useState("");
  const [total, setTotal] = useState("");
  const [included, setIncluded] = useState<string[]>([]);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [wrap, setWrap] = useState(0); // 0 = off

  const [suggesting, setSuggesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isCustom = choice === CUSTOM;
  const occasion = isCustom ? customName.trim().replace(/\s+/g, " ") : choice;
  const totalNum = Math.max(0, Math.floor(Number(total) || 0));
  const chosen = people.filter((p) => included.includes(p.id));
  const allocated = chosen.reduce((sum, p) => sum + (amounts[p.id] ?? 0), 0);
  const remaining = totalNum - allocated;
  const minEach = MIN_GIFT + wrap;

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        router.push("/login");
        return;
      }
      setEmail(data.user.email ?? "");
      const [peopleRes, plansRes, keptRes] = await Promise.all([
        supabase.from("people").select("*").order("name"),
        supabase.from("season_plans").select("*").order("updated_at", { ascending: false }),
        supabase.from("kept_gifts").select("*"),
      ]);
      const list: Person[] = peopleRes.data ?? [];
      setPeople(list);
      setPlans(plansRes.data ?? []);
      setKept(keptRes.data ?? []);
      setNow(Date.now());
      if (plansRes.error) setError(`Couldn't load saved plans: ${plansRes.error.message}`);
      // Start a new Christmas plan with everyone it applies to ticked
      setIncluded(list.filter((p) => fits(p, "Christmas", false)).map((p) => p.id));
      setLoaded(true);
    });
  }, [router]);

  function startNew(nextChoice = "Christmas") {
    setPlanId(null);
    setChoice(nextChoice);
    setCustomName("");
    setTotal("");
    setAmounts({});
    setReasons({});
    setWrap(0);
    setError("");
    setNotice("");
    setIncluded(people.filter((p) => fits(p, nextChoice, nextChoice === CUSTOM)).map((p) => p.id));
  }

  function changeOccasion(next: string) {
    // Changing the occasion of a new plan re-ticks the people it applies to
    setChoice(next);
    setNotice("");
    if (!planId) setIncluded(people.filter((p) => fits(p, next, next === CUSTOM)).map((p) => p.id));
  }

  function openPlan(plan: SeasonPlan) {
    setPlanId(plan.id);
    if (OCCASION_CHOICES.includes(plan.occasion)) {
      setChoice(plan.occasion);
      setCustomName("");
    } else {
      setChoice(CUSTOM);
      setCustomName(plan.occasion);
    }
    setTotal(String(plan.total));
    setWrap(plan.wrap_allowance ?? 0);
    setIncluded(plan.people.map((p) => p.person_id).filter((id) => people.some((p) => p.id === id)));
    setAmounts(Object.fromEntries(plan.people.map((p) => [p.person_id, p.amount])));
    setReasons(Object.fromEntries(plan.people.map((p) => [p.person_id, p.reason ?? ""])));
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggle(id: string) {
    setNotice("");
    setIncluded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // The total is locked: one person's amount can never push the plan over it
  function setAmount(id: string, value: string) {
    const others = chosen.filter((p) => p.id !== id).reduce((sum, p) => sum + (amounts[p.id] ?? 0), 0);
    const n = Math.max(0, Math.floor(Number(value) || 0));
    setAmounts((prev) => ({ ...prev, [id]: Math.min(n, Math.max(0, totalNum - others)) }));
    setNotice("");
  }

  // Agent 6: Budget Planner (one Gemini call, no product searches)
  async function suggestSplit() {
    setError("");
    setNotice("");
    if (!occasion) return setError("Name the occasion first.");
    if (totalNum <= 0) return setError("Enter a total budget first.");
    if (chosen.length === 0) return setError("Tick at least one person.");
    setSuggesting(true);
    try {
      const res = await fetch("/api/plan-budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasion,
          total: totalNum,
          wrap,
          people: chosen.map((p) => ({
            id: p.id,
            name: p.name,
            relationship: p.relationship,
            relationship_detail: p.relationship_detail,
            age_range: p.age_range,
            budget: p.occasion_budgets?.[occasion] ?? p.budget,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't suggest a split");
      const split: { person_id: string; amount: number; reason: string }[] = data.split ?? [];
      setAmounts(Object.fromEntries(split.map((r) => [r.person_id, r.amount])));
      setReasons(Object.fromEntries(split.map((r) => [r.person_id, r.reason])));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't suggest a split");
    } finally {
      setSuggesting(false);
    }
  }

  // Saves the plan, and copies each amount to that person's budget for this occasion
  async function savePlan() {
    setError("");
    setNotice("");
    if (!occasion) return setError("Name the occasion first.");
    if (totalNum <= 0) return setError("Enter a total budget first.");
    if (chosen.length === 0) return setError("Tick at least one person.");
    if (remaining < 0) return setError(`You're ${money(-remaining)} over the total. Lower someone's amount.`);
    const short = chosen.find((p) => (amounts[p.id] ?? 0) < minEach);
    if (short) {
      return setError(
        `${short.name} needs at least ${money(minEach)}${wrap > 0 ? " (gift plus wrapping)" : ""}. Adjust the amounts.`
      );
    }

    setSaving(true);
    try {
      const row = {
        occasion,
        year: yearFor(occasion),
        total: totalNum,
        wrap_allowance: wrap,
        people: chosen.map((p) => ({ person_id: p.id, amount: amounts[p.id] ?? 0, reason: reasons[p.id] ?? "" })),
        updated_at: new Date().toISOString(),
      };
      const saved = planId
        ? await supabase.from("season_plans").update(row).eq("id", planId).select().single()
        : await supabase.from("season_plans").insert(row).select().single();
      if (saved.error) throw new Error(saved.error.message);

      // Each person's budget (and wrapping) for this occasion now matches the plan.
      // It can still be changed on their profile later; the summary shows when it differs.
      const updated = await Promise.all(
        chosen.map(async (p) => {
          const settings = { ...(p.occasion_settings ?? {}) };
          const entry = { ...(settings[occasion] ?? {}) };
          if (wrap > 0) entry.wrap = wrap;
          else delete entry.wrap;
          const nextSettings = Object.fromEntries(Object.entries(settings).filter(([o]) => o !== occasion));
          if (Object.keys(entry).length > 0) nextSettings[occasion] = entry;
          const known = allOccasions(p.relationship, p.custom_occasions, p.relationship_detail).includes(occasion);
          const res = await supabase
            .from("people")
            .update({
              occasion_budgets: { ...(p.occasion_budgets ?? {}), [occasion]: amounts[p.id] ?? 0 },
              occasion_settings: nextSettings,
              // Add the occasion as a tab on their profile if it isn't one already
              ...(known ? {} : { custom_occasions: [...(p.custom_occasions ?? []), occasion] }),
            })
            .eq("id", p.id)
            .select()
            .single();
          if (res.error) throw new Error(`${p.name}: ${res.error.message}`);
          return res.data as Person;
        })
      );
      setPeople((prev) => prev.map((p) => updated.find((u) => u.id === p.id) ?? p));
      setPlanId(saved.data.id);
      setPlans((prev) => [saved.data, ...prev.filter((x) => x.id !== saved.data.id)]);
      setNotice(`Saved. Each person's ${occasion} budget is updated on their profile.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the plan");
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan(plan: SeasonPlan) {
    if (!window.confirm(`Delete the ${plan.occasion} ${plan.year} plan? People's budgets stay as they are.`)) return;
    const { error: delError } = await supabase.from("season_plans").delete().eq("id", plan.id);
    if (delError) return setError(delError.message);
    setPlans((prev) => prev.filter((x) => x.id !== plan.id));
    if (planId === plan.id) startNew();
  }

  const current = plans.find((p) => p.id === planId) ?? null;

  if (!loaded) {
    return (
      <>
        <AppHeader email={email} />
        <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
          <CartLoader label="Loading your planner..." />
        </main>
      </>
    );
  }

  return (
    <>
      <AppHeader email={email} />
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="font-display text-title text-ink">Wrapped Budget Planner</h1>
        <p className="mt-2 text-muted">
          Set one budget for an occasion, choose who&apos;s included, and split it. Each person&apos;s share becomes their
          budget for that occasion.
        </p>

        {/* Saved plans */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {plans.map((p) => (
            <span
              key={p.id}
              className={`inline-flex items-center rounded-full border text-meta ${
                p.id === planId ? "border-brand bg-brand/10 text-brand" : "border-line bg-white"
              }`}
            >
              <button onClick={() => openPlan(p)} className="py-1 pl-3 pr-2 font-medium">
                {p.occasion} {p.year} · {money(p.total)}
              </button>
              <button
                onClick={() => deletePlan(p)}
                aria-label={`Delete ${p.occasion} ${p.year} plan`}
                className="pr-3 text-muted hover:text-red-600"
              >
                ×
              </button>
            </span>
          ))}
          {plans.length === 0 && <span className="text-meta text-muted">No saved plans yet.</span>}
          {(planId || plans.length > 0) && (
            <button onClick={() => startNew()} className="text-meta font-medium text-brand hover:underline">
              + New plan
            </button>
          )}
        </div>

        {people.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-line bg-white p-8 text-center">
            <p className="text-subheading font-semibold">No people yet</p>
            <p className="mt-1 text-muted">Add the people you shop for, then come back to plan your budget.</p>
            <Link href="/people" className="mt-4 inline-block rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark">
              Add a person
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Step 1 */}
            <Step n={1} title="Occasion and total">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-meta font-medium">
                  Occasion
                  <select
                    value={choice}
                    onChange={(e) => changeOccasion(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand"
                  >
                    {OCCASION_CHOICES.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                    <option value={CUSTOM}>Other occasion…</option>
                  </select>
                  {isCustom && (
                    <input
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="e.g. Hanukkah, Diwali, Eid"
                      className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand"
                    />
                  )}
                </label>
                <label className="block text-meta font-medium">
                  Total budget ($)
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={total}
                    onChange={(e) => {
                      setTotal(e.target.value);
                      setNotice("");
                    }}
                    placeholder="e.g. 600"
                    className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand"
                  />
                </label>
              </div>
            </Step>

            {/* Step 2 */}
            <Step n={2} title="Who's included">
              <div className="mb-2 flex items-center justify-between text-meta">
                <span className="text-muted">
                  {chosen.length} of {people.length} selected
                </span>
                <span className="flex gap-3">
                  <button onClick={() => setIncluded(people.map((p) => p.id))} className="font-medium text-brand hover:underline">
                    Select all
                  </button>
                  <button onClick={() => setIncluded([])} className="font-medium text-muted hover:text-ink">
                    Clear
                  </button>
                </span>
              </div>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {people.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-paper">
                      <input
                        type="checkbox"
                        checked={included.includes(p.id)}
                        onChange={() => toggle(p.id)}
                        className="h-4 w-4 accent-[#1d627a]"
                      />
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-meta font-semibold text-brand">
                        {initials(p.name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-meta">
                        <span className="font-semibold">{p.name}</span>{" "}
                        <span className="text-muted">· {relationshipLabel(p.relationship, p.relationship_detail)}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </Step>

            {/* Step 3 */}
            <Step
              n={3}
              title="Split the budget"
              tip={
                <InfoTip label="About the split">
                  WrapWise suggests a split based on each relationship (partners and parents usually get more than
                  coworkers). Change any amount you like. The total is locked, so the amounts can never add up to more
                  than it.
                </InfoTip>
              }
            >
              {/* Optional wrapping, counted inside each person's amount */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-paper px-3 py-2.5 text-meta">
                <button
                  role="switch"
                  aria-checked={wrap > 0}
                  aria-label="Include wrapping"
                  onClick={() => setWrap(wrap > 0 ? 0 : 10)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${wrap > 0 ? "bg-accent" : "bg-line"}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${wrap > 0 ? "left-[1.375rem]" : "left-0.5"}`} />
                </button>
                <span className="font-medium">Include wrapping</span>
                {wrap > 0 && (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted">per person:</span>
                    {WRAP_PRESETS.map((n) => (
                      <button
                        key={n}
                        onClick={() => setWrap(n)}
                        className={`rounded-full border px-2.5 py-0.5 ${
                          wrap === n ? "border-accent bg-accent/10 font-medium text-accent" : "border-line bg-white"
                        }`}
                      >
                        {money(n)}
                      </button>
                    ))}
                    <input
                      type="number"
                      min="1"
                      aria-label="Custom wrap amount"
                      placeholder="Custom"
                      value={WRAP_PRESETS.includes(wrap) ? "" : wrap}
                      onChange={(e) => setWrap(Math.max(0, Math.floor(Number(e.target.value) || 0)) || 10)}
                      className="w-24 rounded-full border border-line bg-white px-3 py-0.5 outline-none focus:border-brand"
                    />
                  </span>
                )}
              </div>

              <button
                onClick={suggestSplit}
                disabled={suggesting || chosen.length === 0 || totalNum <= 0}
                className="mt-4 inline-flex items-center gap-2 rounded-full border border-accent px-4 py-2 text-meta font-medium text-accent hover:bg-accent/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                  <path d="M12 3v18M5 8l7-5 7 5M5 16l7 5 7-5" />
                </svg>
                {suggesting ? "Thinking..." : chosen.some((p) => amounts[p.id]) ? "Suggest again" : "Suggest a split"}
              </button>

              {chosen.length > 0 && (
                <ul className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line">
                  {chosen.map((p) => {
                    const amount = amounts[p.id] ?? 0;
                    return (
                      <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-meta font-semibold text-brand">
                          {initials(p.name)}
                        </span>
                        <span className="min-w-0 flex-1 text-meta">
                          <span className="block truncate font-semibold">{p.name}</span>
                          <span className="block text-muted">
                            {wrap > 0 && amount > 0
                              ? `Gift up to ${money(Math.max(0, amount - wrap))} · Wrap ${money(wrap)}`
                              : reasons[p.id] || relationshipLabel(p.relationship, p.relationship_detail)}
                          </span>
                        </span>
                        <label className="flex items-center gap-1 text-meta">
                          <span className="text-muted">$</span>
                          <input
                            type="number"
                            min="0"
                            inputMode="numeric"
                            aria-label={`Amount for ${p.name}`}
                            value={amount || ""}
                            placeholder="0"
                            onChange={(e) => setAmount(p.id, e.target.value)}
                            className={`w-20 rounded-lg border bg-white px-2 py-1 text-right outline-none focus:border-brand ${
                              amount > 0 && amount < minEach ? "border-red-400" : "border-line"
                            }`}
                          />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Live total */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-meta">
                <span className="text-muted">
                  Allocated <span className="font-semibold text-ink">{money(allocated)}</span> of {money(totalNum)}
                </span>
                <span
                  className={`rounded-full px-3 py-1 font-medium ${
                    remaining < 0 ? "bg-red-50 text-red-700" : remaining === 0 ? "bg-brand/10 text-brand" : "bg-cream text-ink"
                  }`}
                >
                  {remaining < 0 ? `${money(-remaining)} over` : `${money(remaining)} remaining`}
                </span>
              </div>

              {error && <p className="mt-3 text-meta text-red-600">{error}</p>}
              {notice && <p className="mt-3 text-meta text-brand">{notice}</p>}

              <button
                onClick={savePlan}
                disabled={saving || chosen.length === 0 || totalNum <= 0 || remaining < 0}
                className="mt-4 w-full rounded-full bg-brand px-6 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-50 sm:w-auto"
              >
                {saving ? "Saving..." : planId ? "Save changes" : "Save plan"}
              </button>
            </Step>

            {/* Summary of a saved plan */}
            {current && <PlanSummary plan={current} people={people} kept={kept} now={now} />}
          </div>
        )}
      </main>
    </>
  );
}

// Each person's share, what's kept and bought, and spent vs. remaining for the whole occasion
function PlanSummary({ plan, people, kept, now }: { plan: SeasonPlan; people: Person[]; kept: KeptGift[]; now: number }) {
  const rows = plan.people
    .map((row) => {
      const person = people.find((p) => p.id === row.person_id);
      if (!person) return null;
      const theirs = kept.filter((k) => k.person_id === person.id && k.occasion === plan.occasion);
      const bought = theirs.filter((k) => k.bought && k.bought_at && now - new Date(k.bought_at).getTime() < YEAR_MS);
      const spent = bought.reduce((sum, k) => sum + (k.product.price ?? 0), 0);
      const profileAmount = person.occasion_budgets?.[plan.occasion];
      return { person, amount: row.amount, kept: theirs.length, bought: bought.length, spent, profileAmount };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  const spent = rows.reduce((sum, r) => sum + r.spent, 0);
  const left = plan.total - spent;

  return (
    <section className="rounded-2xl border border-line border-t-4 border-t-accent bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-subheading font-semibold">
          {plan.occasion} {plan.year} summary
        </h2>
        <p className="text-meta text-muted">
          Spent <span className="font-semibold text-accent">{money(Math.round(spent * 100) / 100)}</span> of{" "}
          {money(plan.total)} · {left >= 0 ? `${money(Math.round(left * 100) / 100)} left` : `${money(Math.round(-left * 100) / 100)} over`}
        </p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-cream">
        <div
          className={`h-full rounded-full ${spent > plan.total ? "bg-red-500" : "bg-accent"}`}
          style={{ width: `${Math.min(100, plan.total > 0 ? (spent / plan.total) * 100 : 0)}%` }}
        />
      </div>
      <ul className="mt-4 divide-y divide-line text-meta">
        {rows.map((r) => (
          <li key={r.person.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="min-w-0 flex-1">
              <Link
                href={`/people/${r.person.id}?occasion=${encodeURIComponent(plan.occasion)}`}
                className="block truncate font-semibold hover:text-brand"
              >
                {r.person.name}
              </Link>
              <span className="block text-muted">
                {r.kept} saved · {r.bought} bought
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className={r.spent > r.amount ? "font-semibold text-red-600" : "font-semibold text-ink"}>
                {money(Math.round(r.spent * 100) / 100)}
              </span>
              <span className="text-muted"> / {money(r.amount)}</span>
            </span>
            {r.profileAmount !== undefined && r.profileAmount > 0 && r.profileAmount !== r.amount && (
              <span className="basis-full text-muted">
                Budget changed on their profile to {money(r.profileAmount)}.
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
