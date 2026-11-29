import { MIN_PRICE, SKIP_PHRASES, SKIP_WORDS, type Store } from "@/lib/stores";

export type Product = {
  title: string;
  store: string;
  price: number | null;
  url: string;
  image: string | null;
  source: "shopify" | "tavily";
  score: number;
  idea?: string;
  shipNote?: string;
};

export type ShopifyProduct = {
  title: string;
  handle: string;
  product_type?: string;
  tags?: string[] | string;
  variants: { price: string; available?: boolean }[];
  images: { src: string }[];
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "gift", "gifts", "set", "kit", "premium", "luxury",
  "small", "large", "mini", "canada", "canadian", "her", "him", "their",
]);

export function keywordsFrom(phrases: string[]): string[] {
  const words = phrases
    .join(" ")
    .toLowerCase()
    .split(/[^a-zà-ÿ0-9]+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return [...new Set(words)];
}

export function isSkippable(title: string): boolean {
  const t = title.toLowerCase();
  const words = new Set(t.split(/[^a-zà-ÿ0-9-]+/));
  return SKIP_PHRASES.some((p) => t.includes(p)) || SKIP_WORDS.some((w) => words.has(w));
}

function matchScore(keywords: string[], title: string, extra: string): number {
  let score = 0;
  for (const k of keywords) {
    const pattern = new RegExp(`(^|[^a-z])${k}`);
    if (pattern.test(title)) score += 2;
    else if (pattern.test(extra)) score += 1;
  }
  return score;
}

// Download each store's product list once per search
export async function loadStores(stores: Store[]): Promise<Map<string, ShopifyProduct[]>> {
  const results = await Promise.all(
    stores.map(async (store) => {
      try {
        const res = await fetch(`https://${store.domain}/products.json?limit=250`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) return [store.domain, []] as const;
        const data = await res.json();
        return [store.domain, (data.products ?? []) as ShopifyProduct[]] as const;
      } catch {
        return [store.domain, []] as const; // a slow or broken store never breaks the search
      }
    })
  );
  return new Map(results.map(([domain, items]) => [domain, [...items]]));
}

// Find products in one store that match one gift idea
export function matchStore(
  store: Store,
  items: ShopifyProduct[],
  keywords: string[],
  budgetMax: number,
  idea: string,
  mustInclude: string[] = []
): Product[] {
  const results: Product[] = [];
  for (const p of items) {
    if (!p.title || isSkippable(p.title)) continue;
    if (!p.images?.length) continue;

    const inStock = (p.variants ?? []).filter((v) => v.available !== false);
    if (inStock.length === 0) continue;

    const price = Math.min(...inStock.map((v) => parseFloat(v.price)));
    if (!(price >= MIN_PRICE) || price > budgetMax) continue; // skips $0, under $5 and over budget

    const tags = Array.isArray(p.tags) ? p.tags.join(" ") : p.tags ?? "";

    // If the idea is themed (like hockey), the product must actually mention the theme
    if (mustInclude.length > 0) {
      const text = `${p.title} ${tags}`.toLowerCase();
      if (!mustInclude.some((w) => text.includes(w))) continue;
    }

    const score = matchScore(keywords, p.title.toLowerCase(), `${tags} ${p.product_type ?? ""}`.toLowerCase());
    if (score === 0) continue;

    results.push({
      title: p.title,
      store: store.name,
      price,
      url: `https://${store.domain}/products/${p.handle}`,
      image: p.images[0].src,
      source: "shopify",
      score,
      idea,
    });
  }
  return results;
}
