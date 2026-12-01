"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import InfoTip from "@/components/InfoTip";

const REASONS = ["Already has it", "Not their style", "Wrong gender", "Wrong interest", "Too expensive", "Too generic"];

type Props = {
  product: Product;
  reason?: string;
  kept?: boolean;
  onToggleKeep?: (product: Product) => void;
  onNotForThem?: (product: Product, reason: string) => void;
};

// Simple gift-box icon, used when a store doesn't share a product photo
export function GiftIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className} aria-hidden="true">
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8" />
      <path d="M12 8v13" />
      <path d="M12 8c-1.5-3-5-3.5-5-1.25C7 8 9 8 12 8Z" />
      <path d="M12 8c1.5-3 5-3.5 5-1.25C17 8 15 8 12 8Z" />
    </svg>
  );
}

export default function GiftCard({ product, reason, kept = false, onToggleKeep, onNotForThem }: Props) {
  const [asking, setAsking] = useState(false);
  const price = product.price !== null ? `$${product.price.toFixed(2)}` : "See price on site";

  return (
    <div className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:shadow-md">
      <a href={product.url} target="_blank" rel="noopener noreferrer" className="block">
        {product.image ? (
          <img src={product.image} alt={product.title} className="aspect-square w-full bg-white object-contain" />
        ) : (
          <div className="flex aspect-square w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-cream to-paper px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-brand shadow-sm">
              <GiftIcon className="h-8 w-8" />
            </div>
            <p className="text-meta font-semibold text-ink">{product.store}</p>
            <p className="text-meta text-muted">View photo on store site</p>
          </div>
        )}
      </a>

      {onToggleKeep && (
        <button
          onClick={() => onToggleKeep(product)}
          aria-label={kept ? "Remove from kept gifts" : "Keep this gift"}
          title={kept ? "Remove from kept gifts" : "Keep this gift"}
          className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-subheading shadow ${
            kept ? "text-accent" : "text-muted hover:text-accent"
          }`}
        >
          {kept ? "♥" : "♡"}
        </button>
      )}

      <div className="flex flex-1 flex-col gap-1 p-4 text-meta">
        <a
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold leading-snug hover:text-brand"
        >
          {product.title}
        </a>
        <p className="text-muted">{product.store}</p>
        <p className="font-semibold text-accent">{price}</p>
        {product.shipNote && <p className="text-meta text-muted">⏱ {product.shipNote}</p>}
        {(reason || product.why) && (
          <p className="mt-2 border-t border-line pt-2 leading-snug">
            <span className="block font-semibold text-accent">Why this gift</span>
            <span className="text-muted">{reason || product.why}</span>
          </p>
        )}

        {onNotForThem && !asking && (
          <button
            onClick={() => setAsking(true)}
            className="mt-auto self-start pt-3 text-meta text-muted hover:text-ink"
          >
            👎 Not for them
          </button>
        )}
        {onNotForThem && asking && (
          <div className="mt-3 rounded-xl bg-paper p-3">
            <p className="text-meta font-medium">
              What&apos;s wrong with it?
              <InfoTip label="How feedback is used">
                Your answer changes future searches. &quot;Already has it&quot; or &quot;Too generic&quot; skips that kind
                of item, &quot;Not their style&quot; skips that store&apos;s version, &quot;Wrong gender&quot; only allows
                that kind of item when it&apos;s clearly made for them, and &quot;Too expensive&quot; lowers prices for
                this occasion.
              </InfoTip>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    setAsking(false);
                    onNotForThem(product, r);
                  }}
                  className="rounded-full border border-line bg-white px-2.5 py-1 text-meta hover:border-accent hover:text-accent"
                >
                  {r}
                </button>
              ))}
              <button onClick={() => setAsking(false)} className="px-2 py-1 text-meta text-muted hover:text-ink">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
