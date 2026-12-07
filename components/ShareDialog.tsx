"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import InfoTip from "@/components/InfoTip";
import type { GiftSearch, KeptGift, Person, Product } from "@/lib/types";
import { storeName } from "@/lib/stores";

const supabase = createClient();

type Props = {
  person: Person;
  occasions: string[];
  kept: KeptGift[];
  searches: GiftSearch[];
  hiddenUrls: Set<string>;
  onClose: () => void;
};

type Item = { occasion: string; product: Product; saved: boolean };
type ShareRow = { token: string; label: string | null; occasion: string | null; created_at: string };

function makeToken() {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "").slice(0, 8);
}

// Keep only what the share page needs
function slim(p: Product): Product {
  return { title: p.title, store: p.store, price: p.price, url: p.url, image: p.image };
}

export default function ShareDialog({ person, occasions, kept, searches, hiddenUrls, onClose }: Props) {
  const firstName = person.name.split(" ")[0];
  const [occasion, setOccasion] = useState<string>("ALL");
  const [include, setInclude] = useState<"saved" | "all">("saved");
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newLink, setNewLink] = useState("");
  const [copied, setCopied] = useState("");
  const [shares, setShares] = useState<ShareRow[]>([]);

  useEffect(() => {
    supabase
      .from("gift_shares")
      .select("token, label, occasion, created_at")
      .eq("person_id", person.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setShares(data ?? []));
  }, [person.id]);

  // Every gift that could go in this link
  const items: Item[] = useMemo(() => {
    const inScope = (o: string) => occasion === "ALL" || o === occasion;
    const list: Item[] = [];
    const seen = new Set<string>();
    const add = (o: string, p: Product, saved: boolean) => {
      const key = `${o}|${p.url}`;
      if (seen.has(key) || hiddenUrls.has(p.url)) return;
      seen.add(key);
      list.push({ occasion: o, product: slim(p), saved });
    };
    for (const k of kept) if (inScope(k.occasion)) add(k.occasion, k.product, true);
    if (include === "all") {
      // Latest search for each occasion
      for (const o of occasions) {
        if (!inScope(o)) continue;
        const latest = searches.find((s) => s.occasion === o);
        if (!latest) continue;
        for (const pk of latest.picks ?? []) add(o, pk.product, false);
        for (const set of latest.sets ?? []) for (const p of set.items) add(o, p, false);
        for (const p of latest.products ?? []) add(o, p, false);
      }
    }
    return list;
  }, [occasion, include, kept, searches, occasions, hiddenUrls]);

  const keyOf = (i: Item) => `${i.occasion}|${i.product.url}`;
  const chosen = items.filter((i) => !unticked.has(keyOf(i)));
  const groups = [...new Set(items.map((i) => i.occasion))];

  function toggle(i: Item) {
    setUnticked((prev) => {
      const next = new Set(prev);
      const k = keyOf(i);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  const label =
    `${firstName}'s ` +
    (occasion === "ALL" ? "" : `${occasion} `) +
    (include === "saved" ? "saved gifts" : "gift ideas");

  async function createLink() {
    if (chosen.length === 0) {
      setError("Pick at least one gift to share.");
      return;
    }
    setBusy(true);
    setError("");
    const token = makeToken();
    const { error: insertError } = await supabase.from("gift_shares").insert({
      person_id: person.id,
      occasion: occasion === "ALL" ? null : occasion,
      token,
      label,
      items: chosen.map((i) => ({ occasion: i.occasion, product: i.product })),
    });
    setBusy(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }
    const link = `${window.location.origin}/share/${token}`;
    setNewLink(link);
    setShares((prev) => [
      { token, label, occasion: occasion === "ALL" ? null : occasion, created_at: new Date().toISOString() },
      ...prev,
    ]);
  }

  async function copy(link: string) {
    await navigator.clipboard.writeText(link);
    setCopied(link);
    setTimeout(() => setCopied(""), 2000);
  }

  async function stop(token: string) {
    const { error: delError } = await supabase.from("gift_shares").delete().eq("token", token);
    if (delError) setError(delError.message);
    else {
      setShares((prev) => prev.filter((s) => s.token !== token));
      if (newLink.endsWith(token)) setNewLink("");
    }
  }

  const selectClass = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-brand";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:p-10" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-heading">Share {firstName}&apos;s gifts</h2>
            <p className="text-meta text-muted">
              People with the link see a read-only list. They can&apos;t see interests, dislikes or budgets.
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-heading text-muted hover:text-ink">
            ×
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-meta font-medium">
            Occasion
            <select
              className={selectClass}
              value={occasion}
              onChange={(e) => {
                setOccasion(e.target.value);
                setNewLink("");
              }}
            >
              <option value="ALL">All occasions</option>
              {occasions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
          <div className="text-meta font-medium">
            Include
            <InfoTip label="About what to include">
              &quot;Saved ♥ only&quot; shares just the gifts you&apos;ve saved. &quot;All gift ideas&quot; also adds the
              latest search results, so others can pick something themselves. Untick anything you don&apos;t want to
              share.
            </InfoTip>
            <div className="mt-1 grid grid-cols-2 rounded-full bg-paper p-1">
              {(["saved", "all"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setInclude(v);
                    setNewLink("");
                  }}
                  className={`rounded-full py-1.5 transition ${include === v ? "bg-white text-accent shadow-sm" : "text-muted"}`}
                >
                  {v === "saved" ? "Saved ♥ only" : "All gift ideas"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 max-h-80 overflow-y-auto rounded-xl border border-line">
          {items.length === 0 ? (
            <p className="p-5 text-meta text-muted">
              {include === "saved"
                ? "No saved gifts here yet. Tap ♡ on gifts to save them, or switch to All gift ideas."
                : "No gift ideas here yet. Run a search first."}
            </p>
          ) : (
            groups.map((g) => (
              <div key={g}>
                <p className="sticky top-0 bg-paper px-4 py-2 text-meta font-semibold">{g}</p>
                {items
                  .filter((i) => i.occasion === g)
                  .map((i) => (
                    <label key={keyOf(i)} className="flex cursor-pointer items-center gap-3 border-t border-line px-4 py-2.5">
                      <input type="checkbox" className="h-4 w-4 accent-accent" checked={!unticked.has(keyOf(i))} onChange={() => toggle(i)} />
                      {i.product.image ? (
                        <img src={i.product.image} alt="" className="h-10 w-10 rounded-lg bg-white object-contain" />
                      ) : (
                        <span className="h-10 w-10 rounded-lg bg-cream" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-meta font-medium">{i.product.title}</span>
                        <span className="block text-meta text-muted">
                          {storeName(i.product.store)}
                          {i.product.price !== null && ` · ${i.product.priceFrom ? "From " : ""}$${i.product.price.toFixed(2)}`}
                          {i.saved && " · ♥ saved"}
                        </span>
                      </span>
                    </label>
                  ))}
              </div>
            ))
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-meta text-muted">
            {chosen.length} of {items.length} gifts selected
            {items.length > 0 && (
              <>
                {" · "}
                <button onClick={() => setUnticked(new Set())} className="text-brand hover:underline">
                  Select all
                </button>
                {" · "}
                <button onClick={() => setUnticked(new Set(items.map(keyOf)))} className="text-brand hover:underline">
                  Clear
                </button>
              </>
            )}
          </p>
          <button
            onClick={createLink}
            disabled={busy || chosen.length === 0}
            className="rounded-full bg-brand px-5 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {busy ? "Creating..." : "Create share link"}
          </button>
        </div>

        {newLink && (
          <div className="mt-4 flex gap-2 rounded-xl bg-accent/10 p-3">
            <input readOnly value={newLink} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2 py-1.5 text-meta" />
            <button
              onClick={() => copy(newLink)}
              className="rounded-full bg-accent px-4 py-1.5 text-meta font-medium text-white hover:opacity-90"
            >
              {copied === newLink ? "Copied" : "Copy link"}
            </button>
            <a
              href={newLink}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-accent bg-white px-4 py-1.5 text-meta font-medium text-accent hover:bg-accent/5"
            >
              Open link ↗
            </a>
          </div>
        )}

        {error && <p className="mt-3 text-meta text-red-600">{error}</p>}

        {shares.length > 0 && (
          <div className="mt-6 border-t border-line pt-4">
            <p className="text-meta font-semibold">Your shared links for {firstName}</p>
            <ul className="mt-2 space-y-2">
              {shares.map((s) => {
                const link = `${typeof window !== "undefined" ? window.location.origin : ""}/share/${s.token}`;
                return (
                  <li key={s.token} className="flex flex-wrap items-center justify-between gap-2 text-meta">
                    <span className="text-ink">
                      {s.label ?? (s.occasion ? `${firstName}'s ${s.occasion} list` : `${firstName}'s saved gifts`)}
                    </span>
                    <span className="flex gap-3">
                      <button onClick={() => copy(link)} className="text-brand hover:underline">
                        {copied === link ? "Copied" : "Copy"}
                      </button>
                      <a href={link} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                        Open ↗
                      </a>
                      <button onClick={() => stop(s.token)} className="text-muted hover:text-red-600">
                        Stop sharing
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
