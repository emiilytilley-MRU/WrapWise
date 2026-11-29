import { MIN_PRICE, SKIP_PHRASES, SKIP_WORDS, type Store } from "@/lib/stores";

export type Product = {
  title: string;
  store: string;
  price: number | null;
  url: string;
  image: string | null;
  source: "shopify" | "tavily";
  score: number;
};

type ShopifyProduct = {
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

async function searchStore(store: Store, keywords: string[], budgetMax: number): Promise<Product[]> {
  try {
    const res = await fetch(`https://${store.domain}/products.json?limit=250`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items: ShopifyProduct[] = data.products ?? [];
    const results: Product[] = [];

    for (const p of items) {
      if (!p.title || isSkippable(p.title)) continue;
      if (!p.images?.length) continue;

      const inStock = (p.variants ?? []).filter((v) => v.available !== false);
      if (inStock.length === 0) continue;

      const price = Math.min(...inStock.map((v) => parseFloat(v.price)));
      if (!(price >= MIN_PRICE) || price > budgetMax) continue; // skips $0, under $5 and over budget

      const tags = Array.isArray(p.tags) ? p.tags.join(" ") : p.tags ?? "";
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
      });
    }
    return results;
  } catch {
    return []; // a slow or broken store never breaks the whole search
  }
}

export async function searchShopify(stores: Store[], keywords: string[], budgetMax: number, max = 20) {
  const lists = await Promise.all(stores.map((s) => searchStore(s, keywords, budgetMax)));
  const all = lists.flat().sort((a, b) => b.score - a.score);

  const perStore: Record<string, number> = {};
  const picked: Product[] = [];
  for (const p of all) {
    if ((perStore[p.store] ?? 0) >= 3) continue; // max 3 per store for variety
    perStore[p.store] = (perStore[p.store] ?? 0) + 1;
    picked.push(p);
    if (picked.length >= max) break;
  }
  return picked;
}