"use client";

import Link from "next/link";
import { useState } from "react";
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


// A slim list of the next occasions, each linking to that person's profile on that occasion
export default function ComingUp({ upcoming, firstPersonId }: { upcoming: Upcoming[]; firstPersonId: string }) {
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? upcoming : upcoming.slice(0, COMING_UP_COUNT);

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-subheading font-semibold">
          <CalendarIcon className="h-5 w-5 text-accent" />
          Coming up
        </h2>
        {upcoming.length > COMING_UP_COUNT && (
          <button onClick={() => setShowAll(!showAll)} className="text-meta font-medium text-brand hover:underline">
            {showAll ? "Show less" : `View all (${upcoming.length})`}
          </button>
        )}
      </div>

      {upcoming.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-sm">
          <p className="text-meta text-muted">No dates yet. Add a birthday or anniversary to see what&apos;s coming up.</p>
          <Link
            href={`/people/${firstPersonId}?edit=1`}
            className="rounded-full border border-brand px-4 py-1.5 text-meta font-medium text-brand hover:bg-brand/5"
          >
            Add a date
          </Link>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          {list.map(({ person, occasion, timing }) => {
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
                  <span
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-meta font-medium ${
                      close ? "bg-accent text-white" : "bg-cream text-ink"
                    }`}
                  >
                    {inDays(days)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
