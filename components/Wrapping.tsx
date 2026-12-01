"use client";

import { useState } from "react";
import InfoTip from "@/components/InfoTip";
import type { WrapIdea } from "@/lib/types";

export const WRAP_PRESETS = [5, 10, 15];

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function RibbonIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 8c-1.6-3-5.5-3.6-5.5-1.2C6.5 8.3 9 8 12 8Zm0 0c1.6-3 5.5-3.6 5.5-1.2C17.5 8.3 15 8 12 8Z" />
      <path d="M12 8l-3.5 13M12 8l3.5 13" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

// "Gift up to $40 · Wrapping $10 · Total $50"
export function budgetSplit(budget: number, wrap: number) {
  return `Gift up to ${money(Math.max(0, budget - wrap))} · Wrapping ${money(wrap)} · Total ${money(budget)}`;
}

// Optional wrapping, tucked away at the bottom of the search box. Collapsed by default.
export function WrappingSettings({
  allowance,
  budget,
  disabled,
  onChange,
}: {
  allowance: number; // 0 = off
  budget: number | null;
  disabled?: boolean;
  onChange: (allowance: number) => void;
}) {
  const on = allowance > 0;
  const [custom, setCustom] = useState("");
  const tooBig = on && budget !== null && budget - allowance < 5;

  return (
    <details className="group mt-5 border-t border-line pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-meta">
        <RibbonIcon className="h-4 w-4 text-accent" />
        <span className="font-medium">Gift wrapping</span>
        <span className="text-muted">(optional) · {on ? `On, ${money(allowance)}` : "Off"}</span>
        <span className="ml-auto">
          <Chevron />
        </span>
      </summary>

      <div className="mt-3 space-y-3 rounded-xl bg-paper p-3 text-meta">
        <div className="flex items-center justify-between gap-3">
          <span>
            Include wrapping
            <InfoTip label="About wrapping">
              Sets aside part of the budget for wrapping, so the gift plus wrapping never goes over it. The Wrap Stylist
              then suggests a wrap idea for each top pick, with estimated supply prices.
            </InfoTip>
          </span>
          <button
            role="switch"
            aria-checked={on}
            aria-label="Include wrapping"
            disabled={disabled}
            onClick={() => onChange(on ? 0 : 10)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${on ? "bg-accent" : "bg-line"}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
          </button>
        </div>

        {on && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-muted">Wrap allowance</span>
              {WRAP_PRESETS.map((n) => (
                <button
                  key={n}
                  disabled={disabled}
                  onClick={() => onChange(n)}
                  className={`rounded-full border px-3 py-0.5 ${
                    allowance === n ? "border-accent bg-accent/10 font-medium text-accent" : "border-line bg-white hover:border-accent"
                  }`}
                >
                  {money(n)}
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Math.round(Number(custom) * 100) / 100;
                  if (n > 0) onChange(n);
                  setCustom("");
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min="1"
                  placeholder={WRAP_PRESETS.includes(allowance) ? "Custom" : money(allowance)}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  disabled={disabled}
                  aria-label="Custom wrap allowance"
                  className={`w-24 rounded-full border bg-white px-3 py-0.5 outline-none focus:border-brand ${
                    WRAP_PRESETS.includes(allowance) ? "border-line" : "border-accent"
                  }`}
                />
                {custom && (
                  <button type="submit" className="font-medium text-brand hover:underline">
                    Set
                  </button>
                )}
              </form>
            </div>
            {budget === null ? (
              <p className="text-muted">Set a budget for this occasion to include wrapping.</p>
            ) : tooBig ? (
              <p className="text-red-600">The wrap allowance leaves too little for the gift. Pick a smaller amount.</p>
            ) : (
              <p className="font-medium text-ink">{budgetSplit(budget, allowance)}</p>
            )}
          </>
        )}
      </div>
    </details>
  );
}

// Wrap ideas for the top picks, collapsed at the bottom of the results
export function WrapIdeas({ wraps, allowance }: { wraps: WrapIdea[]; allowance: number }) {
  if (wraps.length === 0) return null;
  return (
    <details className="group rounded-2xl border border-line bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-meta">
        <RibbonIcon className="h-4 w-4 text-accent" />
        <span className="font-medium">Wrap ideas</span>
        <span className="hidden text-muted sm:inline">for your top picks · up to {money(allowance)} each</span>
        <span className="ml-auto">
          <Chevron />
        </span>
      </summary>
      <ul className="divide-y divide-line border-t border-line text-meta">
        {wraps.map((w) => (
          <li key={w.url} className="px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <p className="font-semibold text-ink">
                {w.style} <span className="font-normal text-muted">· for {w.title}</span>
              </p>
              <p className="text-muted">
                about {money(w.total)} · {w.minutes} min
              </p>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {w.supplies.map((s) => (
                <span key={s.item} className="rounded-full bg-cream px-2.5 py-0.5 text-ink">
                  {s.item} <span className="text-muted">~{money(s.price)}</span>
                </span>
              ))}
            </div>
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-muted">
              {w.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </li>
        ))}
        <li className="px-4 py-2 text-muted">Prices are estimates.</li>
      </ul>
    </details>
  );
}
