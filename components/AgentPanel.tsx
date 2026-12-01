"use client";

import type { SearchStats } from "@/lib/types";

// A short, collapsible summary of what each of the 4 agents did
export default function AgentPanel({
  stats,
  picks,
  sets,
}: {
  stats: SearchStats;
  picks: number;
  sets: number;
}) {
  const removed = Math.max(0, stats.reviewed - stats.passed);
  const extras = [
    stats.usedBigRetailers ? "also checked big retailers" : "",
    stats.rush ? "last-minute mode: pickup, fast shipping and digital gifts first" : "",
    stats.genderFiltered > 0 ? `skipped ${stats.genderFiltered} made for a different gender or age` : "",
    stats.feedbackFiltered ? `skipped ${stats.feedbackFiltered} based on your "Less like this" feedback` : "",
    stats.unavailableFiltered ? `skipped ${stats.unavailableFiltered} no longer for sale` : "",
    stats.toppedUp ? "looked further because only a few gifts passed the review" : "",
    stats.skipped?.received ? `skipped ${stats.skipped.received} they've already received` : "",
  ].filter(Boolean);

  const steps = [
    {
      agent: "Profiler",
      text: `Planned ${stats.ideas.length} gift ideas`,
      detail: stats.ideas.join(" · "),
    },
    {
      agent: "Product Scout",
      text: `Searched ${stats.storesSearched} Canadian stores and found ${stats.productsFound} matches`,
      detail: extras.join(" · "),
    },
    {
      agent: "Review Analyst",
      text: `Checked ${stats.reviewed} products and removed ${removed} that didn't fit`,
      detail: stats.removedExamples.map((r) => `${r.title}: ${r.note}`).join(" · "),
    },
    {
      agent: "Gift Curator",
      text: `Picked the top ${picks}${sets > 0 ? ` and built ${sets} gift set${sets === 1 ? "" : "s"}` : ""}`,
      detail: "",
    },
  ];

  return (
    <details className="group rounded-2xl border border-line bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4">
        <span className="text-subheading font-semibold">How we picked these</span>
        <span className="text-meta text-muted group-open:hidden">Show the 4 AI agents ▾</span>
        <span className="hidden text-meta text-muted group-open:inline">Hide ▴</span>
      </summary>
      <ol className="space-y-4 border-t border-line px-5 py-5">
        {steps.map((s, i) => (
          <li key={s.agent} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-meta font-semibold text-white">
              {i + 1}
            </span>
            <div>
              <p className="text-body">
                <span className="font-semibold">{s.agent}:</span> {s.text}
              </p>
              {s.detail && <p className="text-meta text-muted">{s.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
