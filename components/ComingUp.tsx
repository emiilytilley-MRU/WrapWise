"use client";

import Link from "next/link";
import { useState } from "react";
import EmptyState from "@/components/EmptyState";
import type { Person } from "@/lib/types";
import { formatDay, inDays, type Timing } from "@/lib/dates";

export type Upcoming = { person: Person; occasion: string; timing: Timing };

const COMING_UP_COUNT = 5;

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function CalendarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" className={className} aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </svg>
  );
}


// Occasions shared by many people: shown once, with everyone listed under it
const GROUPED = ["Christmas"];

type Row =
  | { kind: "single"; item: Upcoming }
  | { kind: "group"; occasion: string; items: Upcoming[] };

// Turns the sorted list into rows, folding everyone's Christmas into one row (where Christmas first appears)
function toRows(upcoming: Upcoming[]): Row[] {
  const rows: Row[] = [];
  const groups = new Map<string, Upcoming[]>();
  for (const u of upcoming) {
    const shared = GROUPED.includes(u.occasion) && upcoming.filter((x) => x.occasion === u.occasion).length > 1;
    if (!shared) {
      rows.push({ kind: "single", item: u });
      continue;
    }
    const existing = groups.get(u.occasion);
    if (existing) existing.push(u);
    else {
      const items = [u];
      groups.set(u.occasion, items);
      rows.push({ kind: "group", occasion: u.occasion, items });
    }
  }
  return rows;
}

function Countdown({ days, close }: { days: number; close: boolean }) {
  return (
    <span
      className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-meta font-medium ${
        close ? "bg-accent text-white" : "bg-cream text-ink"
      }`}
    >
      {inDays(days)}
    </span>
  );
}

// A slim list of the next occasions, each linking to that person's profile on that occasion
export default function ComingUp({ upcoming, firstPersonId }: { upcoming: Upcoming[]; firstPersonId: string }) {
  const [showAll, setShowAll] = useState(false);
  const rows = toRows(upcoming);
  const list = showAll ? rows : rows.slice(0, COMING_UP_COUNT);

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-subheading font-semibold">
          <CalendarIcon className="h-5 w-5 text-accent" />
          Coming up
        </h2>
        {rows.length > COMING_UP_COUNT && (
          <button onClick={() => setShowAll(!showAll)} className="text-meta font-medium text-brand hover:underline">
            {showAll ? "Show less" : `View all (${rows.length})`}
          </button>
        )}
      </div>

      {upcoming.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            compact
            icon="calendar"
            text="No dates yet. Add a birthday or anniversary to see what's coming up."
            action={{ label: "Add a date", href: `/people/${firstPersonId}?edit=1` }}
          />
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          {list.map((row) => {
            if (row.kind === "group") {
              const first = row.items[0].timing;
              // Terracotta when the day, or anyone's need-by date, is within a week
              const close = Math.min(first.daysUntilOccasion, ...row.items.map((u) => u.timing.daysLeft)) <= 7;
              return (
                <li key={`group-${row.occasion}`} className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                      <CalendarIcon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-meta font-semibold text-ink">{row.occasion}</span>
                      <span className="block truncate text-meta text-muted">
                        {formatDay(first.occasionDate)} · {row.items.length} people
                      </span>
                    </span>
                    <Countdown days={first.daysUntilOccasion} close={close} />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 pl-12">
                    {row.items.map(({ person, timing }) => (
                      <Link
                        key={person.id}
                        href={`/people/${person.id}?occasion=${encodeURIComponent(row.occasion)}`}
                        title={
                          timing.needBy.getTime() !== timing.occasionDate.getTime()
                            ? `Need it by ${formatDay(timing.needBy)}`
                            : undefined
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white py-0.5 pl-0.5 pr-2.5 text-meta text-ink transition hover:border-brand hover:text-brand"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-cream text-[11px] font-semibold text-brand">
                          {initials(person.name)}
                        </span>
                        {person.name}
                      </Link>
                    ))}
                  </div>
                </li>
              );
            }

            const { person, occasion, timing } = row.item;
            const days = timing.daysUntilOccasion;
            // Terracotta when the occasion, or the date you need the gift by, is within a week
            const close = Math.min(days, timing.daysLeft) <= 7;
            const needByDiffers = timing.needBy.getTime() !== timing.occasionDate.getTime();
            return (
              <li key={`${person.id}-${occasion}`}>
                <Link
                  href={`/people/${person.id}?occasion=${encodeURIComponent(occasion)}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-paper"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream text-meta font-semibold text-brand">
                    {initials(person.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-meta font-semibold text-ink">
                      {person.name} <span className="font-normal text-muted">· {occasion}</span>
                    </span>
                    <span className="block truncate text-meta text-muted">
                      {formatDay(timing.occasionDate)}
                      {needByDiffers && ` · need it by ${formatDay(timing.needBy)}`}
                    </span>
                  </span>
                  <Countdown days={days} close={close} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
