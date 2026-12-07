"use client";

import { useState } from "react";
import type { Product } from "@/lib/types";
import InfoTip from "@/components/InfoTip";
import { storeName } from "@/lib/stores";

const REASONS = ["Already has it", "Not their style", "Wrong gender", "Wrong interest", "Too expensive", "Too generic"];

type Props = {
  product: Product;
  reason?: string;
  kept?: boolean;
  liked?: boolean;
  onToggleKeep?: (product: Product) => void;
  onLike?: (product: Product) => void;
  onNotForThem?: (product: Product, reason: string) => void;
};

export function ThumbIcon({ down = false, filled = false, className = "" }: { down?: boolean; filled?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      strokeLinecap="round"
      className={`${className} ${down ? "rotate-180" : ""}`}
      aria-hidden="true"
    >
      <path d="M7 10v10H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h3Z" />
      <path d="M7 10l4-7a2 2 0 0 1 2.9 2.2L13 9h5.5a2 2 0 0 1 2 2.4l-1.4 7A2 2 0 0 1 17.1 20H7" />
    </svg>
  );
}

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

export default function GiftCard({ product, reason, kept = false, liked = false, onToggleKeep, onLike, onNotForThem }: Props) {
  const [asking, setAsking] = useState(false);
  const price =
    product.price !== null ? `${product.priceFrom ? "From " : ""}$${product.price.toFixed(2)}` : "See price on site";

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
            <p className="text-meta font-semibold text-ink">{storeName(product.store)}</p>
            <p className="text-meta text-muted">View photo on store site</p>
          </div>
        )}
      </a>

      {product.fast && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-meta font-medium text-brand shadow">
          {product.fast === "digital" ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5V20h16V9.5M9.5 20v-5h5v5" />
            </svg>
          )}
          {product.fast === "digital" ? "Digital" : "Pickup option"}
        </span>
      )}

      {product.wasPrice && product.price !== null && product.wasPrice > product.price && (
        <span
          className={`absolute left-3 ${product.fast ? "top-12" : "top-3"} inline-flex items-center rounded-full bg-accent px-2.5 py-1 text-meta font-semibold text-white shadow`}
        >
          Sale
        </span>
      )}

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
        <p className="text-muted">{storeName(product.store)}</p>
        <p className="font-semibold text-accent">
          {price}
          {product.wasPrice && product.price !== null && product.wasPrice > product.price && (
            <span className="ml-2 font-normal text-muted line-through">${product.wasPrice.toFixed(2)}</span>
          )}
        </p>
        {product.shipNote && <p className="text-meta text-muted">⏱ {product.shipNote}</p>}
        {(reason || product.why) && (
          <p className="mt-2 border-t border-line pt-2 leading-snug">
            <span className="block font-semibold text-accent">Why this gift</span>
            <span className="text-muted">{reason || product.why}</span>
          </p>
        )}

        {(onLike || onNotForThem) && !asking && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
            {onLike && (
              <button
                onClick={() => onLike(product)}
                aria-pressed={liked}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-meta transition ${
                  liked
                    ? "border-brand bg-brand/10 font-medium text-brand"
                    : "border-line text-muted hover:border-brand hover:text-brand"
                }`}
              >
                <ThumbIcon filled={liked} className="h-4 w-4" />
                More like this
              </button>
            )}
            {onNotForThem && (
              <button
                onClick={() => setAsking(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-meta text-muted transition hover:border-accent hover:text-accent"
              >
                <ThumbIcon down className="h-4 w-4" />
                Less like this
              </button>
            )}
          </div>
        )}
        {onNotForThem && asking && (
          <div className="mt-3 rounded-xl bg-paper p-3">
            <p className="text-meta font-medium">
              Why is it not right?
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
