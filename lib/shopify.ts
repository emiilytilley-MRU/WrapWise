import { MIN_PRICE, SKIP_PHRASES, SKIP_WORDS, type Store } from "@/lib/stores";
import { audienceLabel, audienceOf, type Audience } from "@/lib/audience";

export type Product = {
  title: string;
  store: string;
  price: number | null;
  priceFrom?: boolean; // shown as "From $X": several versions, this is the lowest
  wasPrice?: number; // on sale: the regular price (price is the sale price)
  url: string;
  image: string | null;
  source: "shopify" | "tavily";
  score: number;
  idea?: string;
  shipNote?: string;
  bigStore?: boolean; // from a big store or chain (not a small shop)
  audience?: string; // who the store made it for ("women", "men", "unisex", "not stated")
  why?: string; // short "Why this gift" note tied to the person's interests
  fast?: "pickup" | "digital"; // last-minute mode: in-store pickup or a digital/instant gift
  seen?: boolean; // shown in an earlier search (still allowed, just ranked lower)
};

export type ShopifyProduct = {
  title: string;
  handle: string;
  product_type?: string;
  tags?: string[] | string;
  variants: { price: string; available?: boolean; compare_at_price?: string | null }[];
  images: { src: string }[];
  priceFrom?: boolean; // only the lowest of several prices is known (store search results)
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "gift", "gifts", "set", "kit", "premium", "luxury",
  "small", "large", "mini", "canada", "canadian", "her", "him", "their",
  "men", "mens", "women", "womens", "unisex", "man", "woman",
]);

function words(phrase: string): string[] {
  return phrase
    .toLowerCase()
    .split(/[^a-zà-ÿ0-9]+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-zà-ÿ0-9]+/g, " ").trim()} `;
}

// Whole-word (or whole-phrase) match that also allows plurals:
// "mug" matches "Mugs" and "running belt" matches "Running-Belt", but "tea" doesn't match "team"
// and "rink" doesn't match "drink"
export function hasWord(text: string, phrase: string): boolean {
  const p = normalize(phrase).trim();
  if (!p) return false;
  const t = normalize(text);
  return t.includes(` ${p} `) || t.includes(` ${p}s `) || t.includes(` ${p}es `);
}

// Words that are fine in last-minute mode, where gift cards, classes and tickets are welcome
const DIGITAL_OK = new Set(["gift card", "giftcard", "e-gift", "subscription", "ticket", "tickets", "workshop"]);

// Gift cards, e-gifts, classes and experiences: things you can give instantly
export const DIGITAL_WORDS =
  /\b(gift ?card|e-?gift|egift|digital|online class|masterclass|class|classes|course|lesson|lessons|workshop|experience|tickets?|subscription|membership|voucher|e-?book|audiobook)\b/i;

export function isSkippable(title: string, allowDigital = false): boolean {
  const t = title.toLowerCase();
  const words = new Set(t.split(/[^a-zà-ÿ0-9-]+/));
  return (
    SKIP_PHRASES.some((p) => !(allowDigital && DIGITAL_OK.has(p)) && t.includes(p)) ||
    SKIP_WORDS.some((w) => !(allowDigital && DIGITAL_OK.has(w)) && words.has(w))
  );
}

// How well a product matches the idea's search terms.
// "running belt" in the title scores high; a plain "Leather Belt" barely scores, so it's dropped.
export function matchScore(searchTerms: string[], title: string, extra: string): number {
  let score = 0;
  for (const term of searchTerms) {
    const ws = words(term);
    if (ws.length === 0) continue;
    if (ws.length === 1) {
      if (hasWord(title, ws[0])) score += 3;
      else if (hasWord(extra, ws[0])) score += 1;
      continue;
    }
    const compact = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (hasWord(title, ws.join(" "))) score += 4; // the whole phrase, in order
    else if (compact(title).includes(compact(term))) score += 4; // written as one word ("Deskmat" for "desk mat")
    else if (ws.every((w) => hasWord(`${title} ${extra}`, w))) score += 3; // every word somewhere
    else if (compact(`${title} ${extra}`).includes(compact(term))) score += 3;
    else if (hasWord(title, ws[ws.length - 1])) score += 1; // just the main noun
  }
  return score;
}

// Products need at least this score: one solid title match, not a single stray word
export const MIN_MATCH_SCORE = 2;

// Download each store's product list once per search.
// page 2 is the store's next 250 products (only worth asking for when page 1 was full).
// A slow or broken store never breaks or stalls the search: it just counts as empty.
export const PAGE_SIZE = 250;

// ---- Be gentle with stores ----
// Shopify blocks a server that sends too many requests ("429 Too Many Requests"), which empties every
// search. So: keep each store's answers for an hour (searches reuse them), and when a store says
// "too many requests", leave it alone for 10 minutes instead of asking again.
const CACHE_MS = 60 * 60 * 1000;
const COOLDOWN_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; data: ShopifyProduct[] }>();
const coolingDown = new Map<string, number>(); // store domain -> when it can be asked again

function slim(p: ShopifyProduct): ShopifyProduct {
  // Keep only what matching needs (saves memory when cached)
  return {
    title: p.title,
    handle: p.handle,
    product_type: p.product_type,
    tags: p.tags,
    variants: (p.variants ?? []).map((v) => ({ price: v.price, available: v.available, compare_at_price: v.compare_at_price ?? null })),
    images: (p.images ?? []).slice(0, 1).map((i) => ({ src: i.src })),
    priceFrom: p.priceFrom,
  } as ShopifyProduct;
}

async function storeGet(domain: string, url: string, read: (data: unknown) => ShopifyProduct[], timeoutMs: number) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  if ((coolingDown.get(domain) ?? 0) > Date.now()) return hit?.data ?? [];
  try {
    // Our server runs in the US, and stores using Shopify Markets show US visitors US dollar prices
    // ($43 USD for a $60 CAD mouse pad). Ask for the Canadian market and Canadian dollars.
    const sep = url.includes("?") ? "&" : "?";
    const res = await fetch(`${url}${sep}country=CA&currency=CAD`, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Cookie: "localization=CA; cart_currency=CAD", "Accept-Language": "en-CA" },
    });
    if (res.status === 429) {
      coolingDown.set(domain, Date.now() + COOLDOWN_MS);
      return hit?.data ?? [];
    }
    if (!res.ok) return hit?.data ?? [];
    const data = read(await res.json()).map(slim);
    cache.set(url, { at: Date.now(), data });
    return data;
  } catch {
    return hit?.data ?? [];
  }
}

export async function loadStores(
  stores: Store[],
  page = 1,
  timeoutMs = 6000
): Promise<Map<string, ShopifyProduct[]>> {
  const results = await Promise.all(
    stores.map(async (store) => {
      const items = await storeGet(
        store.domain,
        `https://${store.domain}/products.json?limit=${PAGE_SIZE}&page=${page}`,
        (data) => ((data as { products?: ShopifyProduct[] })?.products ?? []) as ShopifyProduct[],
        timeoutMs
      );
      return [store.domain, items] as const;
    })
  );
  return new Map(results.map(([domain, items]) => [domain, [...items]]));
}

// Ask a store's own search for products matching one search term (Shopify's built-in product search).
// This reaches the whole catalogue, not just the newest 250 products. Only products the store says are
// available come back as in stock. A store without this search just returns nothing.
export async function searchStore(store: Store, query: string, timeoutMs = 5000): Promise<ShopifyProduct[]> {
  const url = `https://${store.domain}/search/suggest.json?q=${encodeURIComponent(query)}&resources[type]=product&resources[limit]=10`;
  return storeGet(
    store.domain,
    url,
    (data) => {
      const found: {
        title?: string; handle?: string; type?: string; tags?: string[]; price?: string; price_max?: string; compare_at_price_min?: string; available?: boolean; image?: string | null;
      }[] = (data as { resources?: { results?: { products?: never[] } } })?.resources?.results?.products ?? [];
      return found
        .filter((p) => p.title && p.handle)
        .map((p) => ({
          title: String(p.title),
          handle: String(p.handle),
          product_type: p.type ?? "",
          tags: Array.isArray(p.tags) ? p.tags : [],
          variants: [{ price: String(p.price ?? "0"), available: p.available === true, compare_at_price: p.compare_at_price_min ?? null }],
          // Store search only gives the lowest and highest price, not which one the page shows first
          priceFrom: Number(p.price_max ?? p.price) > Number(p.price ?? 0),
          images: p.image ? [{ src: p.image.startsWith("//") ? `https:${p.image}` : p.image }] : [],
        })) as unknown as ShopifyProduct[];
    },
    timeoutMs
  );
}

// A required word, as its own word or inside a joined-up name ("desk" in "Deskmat"); 4+ letters only
// for the joined-up case, so short words like "mat" don't match inside "format"
export function hasThemeWord(text: string, word: string): boolean {
  if (hasWord(text, word)) return true;
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  return w.length >= 4 && text.toLowerCase().replace(/[^a-z0-9]/g, "").includes(w);
}

// The words that make an idea themed (a team, a hobby), not the product type itself.
// "extended desk mat" with required words "desk, mat" isn't themed: the product type already says it.
export function themeWords(idea: string, mustInclude: string[]): string[] {
  const typeWords = new Set(idea.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(-2));
  return mustInclude.filter((w) => !typeWords.has(w.toLowerCase()) && !typeWords.has(`${w.toLowerCase()}s`));
}

// What to type into a store's own search for an idea: its search phrases, plus the product type from
// the idea itself ("extended desk mat" -> "desk mat"). Single words are joined back into one phrase.
export function storeQueries(idea: string, searchTerms: string[]): string[] {
  const ideaText = idea.toLowerCase();
  const multi = searchTerms.filter((t) => t.trim().includes(" "));
  const singles = searchTerms.map((t) => t.trim().toLowerCase()).filter((t) => t && !t.includes(" "));
  const joined = singles.join(" ");
  const qs = [
    ...multi,
    // Single words that are really one phrase in the idea ("desk", "mat" in "extended desk mat")
    ...(singles.length > 1 && ideaText.includes(joined) ? [joined] : singles),
    ideaText.split(/[^a-z0-9]+/).filter(Boolean).slice(-1)[0] ?? "",
  ];
  return [...new Set(qs.map((q) => q.trim()).filter((q) => q.length > 2))].slice(0, 2);
}

// Find products in one store that match one gift idea.
// `fits` decides if a product suits the person (gender, age); rejected products are counted.
export function matchStore(
  store: Store,
  items: ShopifyProduct[],
  searchTerms: string[],
  budgetMax: number,
  idea: string,
  mustInclude: string[] = [],
  fits: (a: Audience) => boolean = () => true,
  onRejected: () => void = () => {}
): Product[] {
  const results: Product[] = [];
  for (const p of items) {
    if (!p.title || isSkippable(p.title)) continue;
    if (!p.images?.length) continue;

    const inStock = (p.variants ?? []).filter((v) => v.available !== false);
    if (inStock.length === 0) continue;

    // The price the store page shows by default: its first available version (size, colour...).
    // Not the cheapest one, which often isn't what people see when they open the link.
    const price = parseFloat(inStock[0].price);
    // On sale: Shopify's price is already the sale price, and "compare at" is the regular price
    const regular = parseFloat(String(inStock[0].compare_at_price ?? ""));
    const wasPrice = regular > price ? regular : undefined;
    if (!(price >= MIN_PRICE) || price > budgetMax) continue; // skips $0, under $5 and over budget

    const tags = Array.isArray(p.tags) ? p.tags.join(" ") : p.tags ?? "";
    const title = p.title.toLowerCase();
    // Cart add-ons and placeholders ("DO NOT ORDER SEPARATELY", "add-on", deposits) aren't real gifts
    if (/do not (order|remove)|add[- ]on\b|\bdeposit\b|\bplaceholder\b|shipping protection|^_/.test(title)) continue;
    const extra = `${tags} ${p.product_type ?? ""}`.toLowerCase();

    // A gift card idea only matches actual gift cards (not a "Steam Power" board game)
    if (/gift ?card|e-?gift/i.test(idea) && !/gift ?card|giftcard|e-?gift/i.test(title)) continue;

    // If the idea is themed (like the Oilers), the product's NAME must say so. Store tags are too loose
    // ("NHL" on a Hockey Canada hoodie), so only the name and product type count.
    if (mustInclude.length > 0 && !mustInclude.some((w) => hasThemeWord(`${title} ${p.product_type ?? ""}`, w))) continue;

    const score = matchScore(searchTerms, title, extra);
    if (score < MIN_MATCH_SCORE) continue;

    const url = `https://${store.domain}/products/${p.handle}`;
    const audience = audienceOf({ title: p.title, productType: p.product_type, tags, url });
    if (!fits(audience)) {
      onRejected();
      continue;
    }

    results.push({
      title: p.title,
      store: store.name,
      price,
      ...(p.priceFrom ? { priceFrom: true } : {}),
      ...(wasPrice ? { wasPrice } : {}),
      ...(store.chain ? { bigStore: true } : {}),
      url,
      image: p.images[0].src,
      source: "shopify",
      score,
      idea,
      audience: audienceLabel(audience),
    });
  }
  return results;
}
