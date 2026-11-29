import { NextResponse } from "next/server";
import { SHOPIFY_STORES, TAVILY_RETAILERS, CATEGORY_KEYS, MIN_PRICE, type Store } from "@/lib/stores";
import { keywordsFrom, searchShopify, isSkippable, type Product } from "@/lib/shopify";
import { searchTavily } from "@/lib/tavily";

export const maxDuration = 60;

const MAX_STORES = 12;
const ENOUGH_RESULTS = 6;
const SOLO_MIN_SHARE = 0.3; // items under 30% of the budget only show up in pairs
const MAX_PAIRS = 3;

type Bundle = { items: Product[]; total: number };

// Pair up cheaper items so two gifts together fit the budget
function makeBundles(products: Product[], budgetMax: number): Bundle[] {
  const priced = products.filter((p) => p.price !== null && p.price <= budgetMax * 0.7);
  const pairs: (Bundle & { score: number })[] = [];

  for (let i = 0; i < priced.length; i++) {
    for (let j = i + 1; j < priced.length; j++) {
      const a = priced[i];
      const b = priced[j];
      const total = (a.price as number) + (b.price as number);
      if (total > budgetMax || total < budgetMax * 0.5) continue;
      if (a.title === b.title) continue;
      const variety = a.store !== b.store ? 1 : 0;
      pairs.push({ items: [a, b], total, score: a.score + b.score + variety });
    }
  }

  pairs.sort((x, y) => y.score - x.score || y.total - x.total);

  const used = new Set<string>();
  const picked: Bundle[] = [];
  for (const p of pairs) {
    if (p.items.some((it) => used.has(it.url))) continue; // each item used once
    p.items.forEach((it) => used.add(it.url));
    picked.push({ items: p.items, total: Math.round(p.total * 100) / 100 });
    if (picked.length >= MAX_PAIRS) break;
  }
  return picked;
}

export async function POST(req: Request) {
  try {
    const { plan, interests } = await req.json();
    const budgetMax: number = plan.budgetMax ?? 50;

    let categories: string[] = (plan.storeCategories ?? []).filter((c: string) =>
      (CATEGORY_KEYS as readonly string[]).includes(c)
    );

    // Conditional: electronics gifts always include tech stores
    if (plan.isElectronics && !categories.includes("tech")) categories.unshift("tech");
    if (categories.length === 0) categories = ["home", "food"];

    // Mix stores from each category evenly, up to MAX_STORES
    const byCategory = categories.map((c) => SHOPIFY_STORES.filter((s) => s.category === c));
    const stores: Store[] = [];
    for (let i = 0; stores.length < MAX_STORES && byCategory.some((list) => i < list.length); i++) {
      for (const list of byCategory) {
        if (list[i] && stores.length < MAX_STORES) stores.push(list[i]);
      }
    }

    const keywords = keywordsFrom([...(plan.searchTerms ?? []), interests ?? ""]);
    const found = await searchShopify(stores, keywords, budgetMax, 20);

    const bundles = makeBundles(found, budgetMax);
    let singles = found.filter((p) => p.price === null || p.price >= budgetMax * SOLO_MIN_SHARE).slice(0, 12);
    let usedTavily = false;

    // Conditional: electronics, or not enough free matches, so search big retailers too
    if (plan.isElectronics || singles.length < ENOUGH_RESULTS) {
      const domains = [...new Set(categories.flatMap((c) => TAVILY_RETAILERS[c] ?? []))];
      const query = `${(plan.searchTerms ?? []).slice(0, 2).join(" or ")} gift`;
      const extra = (await searchTavily(query, domains)).filter(
        (p) => !isSkippable(p.title) && (p.price === null || (p.price >= MIN_PRICE && p.price <= budgetMax))
      );
      singles = [...singles, ...extra];
      usedTavily = extra.length > 0;
    }

    return NextResponse.json({
      products: singles,
      bundles,
      storesSearched: stores.map((s) => s.name),
      usedTavily,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Product Scout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}