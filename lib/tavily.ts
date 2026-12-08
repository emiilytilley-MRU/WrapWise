import type { Product } from "@/lib/shopify";

const PAGE_TIMEOUT_MS = 4000;

function readMeta(html: string, names: string[]): string | null {
  for (const name of names) {
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, "i"));
    if (a) return a[1];
    const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${name}["']`, "i"));
    if (b) return b[1];
  }
  return null;
}

// ---- Is this a real product page? ----
// Big retailers put each product on its own page with a clear address. Category pages,
// search pages and "shop all" lists also show up in search results, and those aren't gifts.
const PRODUCT_URL: Record<string, RegExp> = {
  "bestbuy.ca": /\/product\//i,
  "canadiantire.ca": /\/pdp\//i,
  "sportchek.ca": /\/pdp\//i,
  "atmosphere.ca": /\/pdp\//i,
  "memoryexpress.com": /\/products\/mx/i,
  "mec.ca": /\/product\//i,
  "sephora.com": /\/product\//i,
  "homedepot.ca": /\/product\//i,
  "rona.ca": /\/product\//i,
  "staples.ca": /\/products\//i,
  "shoppersdrugmart.ca": /\/p\//i,
  "altitude-sports.com": /\/p\//i,
  "canadacomputers.com": /\/(product|en\/[^/]+\/\d+)/i,
  // Lee Valley items end in a number then the name (/45669-felco-number-2-classic-pruner); categories don't
  "leevalley.com": /\/\d{4,}-[^/?#]+\/?(\?|#|$)/i,
};
const LISTING_URL =
  /\/(category|categories|c|collections?|search|brands?|shop-by[^/]*|deals?|sale|clearance|gifts?|gift-ideas|lp|list|lists|browse|departments?|pages|blogs?|articles?|stores?|help|flyer|promotions?)(\/|$|\?)|[?&](q|query|search|text)=/i;

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function looksLikeProductUrl(url: string): boolean {
  const site = siteOf(url);
  let path = "";
  try {
    const u = new URL(url);
    path = u.pathname + u.search;
  } catch {
    return false;
  }
  if (path === "/" || path === "") return false;
  const known = Object.keys(PRODUCT_URL).find((d) => site === d || site.endsWith(`.${d}`));
  if (known) return PRODUCT_URL[known].test(path);
  // Shopify-style stores: /collections/x/products/y is fine
  if (/\/products?\/[^/]+/i.test(path)) return true;
  return !LISTING_URL.test(path);
}

// Titles that aren't a product name (page templates, store pages, lists)
const BAD_TITLE =
  /\b(template|untitled|page not found|404|shop all|shop by|results for|search results|category|collection|best sellers|new arrivals|deals|gift ideas|gift guide)\b|^(home|shop|products?)$/i;

export function cleanTitle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw
    // Codes like "&#x20;" (space) and "&#x7C;" (|) become the real characters
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .split(/ \| | [-–] (Best Buy|Canadian Tire|Staples|Sephora|Indigo|Sport ?Chek|London Drugs|MEC|Altitude Sports|Canada Computers|Memory Express|Simons|Roots|Aritzia|Lee Valley|Structube|Home Depot|RONA|Michaels|DeSerres|Pet Valu|PetSmart|Toys"?R"?Us|Shoppers Drug Mart|Purdys)\b/i)[0]
    .trim();
  if (t.length < 4 || BAD_TITLE.test(t)) return null;
  // A list of plural product types is a category page ("Hand & Pole Pruners, Pruning Shears, Pruning Saws")
  const parts = t.split(/\s*,\s*/);
  if (parts.length >= 3 && parts.every((x) => /s\b/i.test(x.split(/\s+/).pop() ?? ""))) return null;
  return t;
}

// A product name from its web address, when the page title is junk ("General PDP Template"):
// ".../pdp/fanatics-edmonton-oilers-hoodie-0882961p.html" -> "Fanatics Edmonton Oilers Hoodie"
export function titleFromUrl(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    const slug = [...parts].reverse().find((p) => /[a-z]-[a-z]/i.test(p) && p.length > 8);
    if (!slug) return null;
    const words = slug
      .replace(/\.html?$/i, "")
      .split("-")
      .filter((w) => w && !/^\d+[a-z]?$/i.test(w) && !/^[a-z]*\d{4,}[a-z]*$/i.test(w));
    if (words.length < 2) return null;
    return cleanTitle(words.slice(0, 10).map((w) => w[0].toUpperCase() + w.slice(1)).join(" "));
  } catch {
    return null;
  }
}

// Tavily's copy of whole product pages (it can read pages that block our own check). Used for the
// price and "Add to cart" / out-of-stock wording when the store won't let us read the page.
async function extractPages(urls: string[], key: string): Promise<Map<string, string>> {
  const pages = new Map<string, string>();
  if (urls.length === 0) return pages;
  try {
    const res = await fetch("https://api.tavily.com/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ urls: urls.slice(0, 10), extract_depth: "basic", format: "text" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return pages;
    const data = await res.json();
    for (const r of data.results ?? []) if (r?.url && r?.raw_content) pages.set(String(r.url), String(r.raw_content));
  } catch {
    // Extraction is a bonus: without it, those products just aren't shown
  }
  return pages;
}

// Is the page itself a product page? (Only when we could read the page.)
function pageIsProduct(html: string): boolean | null {
  const ogType = readMeta(html, ["og:type"]);
  if (ogType && /product/i.test(ogType)) return true;
  if (/"@type"\s*:\s*"Product"/i.test(html)) return true;
  if (ogType) return false;
  return null;
}

// Price from the page's product data, e.g. "price": "349.99"
function jsonLdPrice(html: string): number | null {
  const m = html.match(/"price"\s*:\s*"?(\d[\d,]*(?:\.\d{1,2})?)"?/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  return n > 0 ? n : null;
}

// Price from page text. Skips amounts that aren't the product's price,
// like "free shipping on orders over $99", "save $20" or "earn up to $188 CT Money".
const NOT_PRICE_BEFORE = /(over|orders?|save|saving|off|earn|up to|shipping|free|from|reward|money|bonus|points?|was|reg\.?|regular|min\.?|minimum|spend|get|plus)\s*:?\s*$/i;
const NOT_PRICE_AFTER = /^\s*(off|ct money|in rewards|back|savings?|or more|\+)/i;
// The product's own price from a page's text: the first price after the product's name. Pages also
// list other products ("customers also bought") and shipping amounts, so the first price on the page
// is often someone else's. Without the name, only a single clear price counts; otherwise none.
export function titledPrice(text: string, title: string): number | null {
  if (!text) return null;
  const name = title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2).slice(0, 4);
  const lower = text.toLowerCase();
  let at = -1;
  for (let n = name.length; n >= 2 && at < 0; n--) {
    const re = new RegExp(name.slice(0, n).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^a-z0-9]+"));
    const m = re.exec(lower);
    if (m) at = m.index;
  }
  if (at >= 0) return saleAware(text.slice(at, at + 600)).price;
  const all: number[] = [];
  const re = /\$\s?(\d[\d,]*(?:\.\d{2})?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 24), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 16);
    if (NOT_PRICE_BEFORE.test(before) || NOT_PRICE_AFTER.test(after)) continue;
    const n = parseFloat(m[1].replace(/,/g, ""));
    if (n > 0) all.push(n);
  }
  return new Set(all).size === 1 ? all[0] : null;
}

// The regular price for a product on sale (from the text after its name), if there is one
function saleWasFor(text: string, title: string, price: number): number | undefined {
  const name = title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2).slice(0, 3);
  const at = name.length >= 2 ? text.toLowerCase().search(new RegExp(name.slice(0, 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^a-z0-9]+"))) : -1;
  const s = saleAware(at >= 0 ? text.slice(at, at + 600) : text);
  return s.price === price && s.was ? s.was : undefined;
}

// Price and, when on sale, the regular price, from the text right after a product's name.
// Handles "Was $49.99 Now $39.99", "Reg. $49.99 Sale $39.99" and "$49.99 $39.99 Save $10".
export function saleAware(text: string): { price: number | null; was?: number } {
  const price = textPrice(text);
  if (price === null) return { price };
  const wasM = text.match(/\b(was|reg\.?|regular(?: price)?|originally|compare at)\s*:?\s*\$\s?(\d[\d,]*(?:\.\d{2})?)/i);
  const was = wasM ? parseFloat(wasM[2].replace(/,/g, "")) : NaN;
  if (was > price) return { price, was };
  // Two prices next to each other with sale words around them: the lower one is the sale price
  const pair = text.match(/\$\s?(\d[\d,]*\.\d{2})\s*(?:CAD)?\s*\$\s?(\d[\d,]*\.\d{2})/i);
  if (pair && /\b(sale|save|clearance|deal|now|off)\b/i.test(text.slice(0, 200))) {
    const a = parseFloat(pair[1].replace(/,/g, "")), b = parseFloat(pair[2].replace(/,/g, ""));
    if (b < a) return { price: b, was: a };
  }
  return { price };
}

export function textPrice(text: string): number | null {
  const re = /\$\s?(\d[\d,]*(?:\.\d{2})?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 24), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 16);
    if (NOT_PRICE_BEFORE.test(before) || NOT_PRICE_AFTER.test(after)) continue;
    const n = parseFloat(m[1].replace(/,/g, ""));
    if (n > 0) return n;
  }
  return null;
}

// Words stores use when a product can't be bought any more.
// "This item is no longer available" is exactly what Best Buy shows for discontinued products.
// Clear wording that the product itself is gone (wins over anything else on the page)
const GONE_TEXT =
  /\b(no longer available|no longer sold|no longer carried|is discontinued|been discontinued|this product is not available|page (was )?not found|couldn['’]t find (that|this) page)\b/i;
// Softer wording, only trusted when the page's product data doesn't say it's in stock
const MAYBE_GONE_TEXT = /\b(product (is )?unavailable|item (is )?unavailable|not available (online|for purchase)|out of stock)\b/i;
// Schema.org availability values (in the page's product data)
const GONE_SCHEMA = /schema\.org\/(OutOfStock|Discontinued|SoldOut)\b/i;
const OK_SCHEMA = /schema\.org\/(InStock|LimitedAvailability|InStoreOnly|OnlineOnly|PreOrder|BackOrder)\b/i;
const GONE_META = /out ?of ?stock|\boos\b|discontinued|sold ?out|unavailable/i;

export type Availability = "available" | "unavailable" | "unknown";

// Signs on a product page that it can be bought right now
const BUYABLE_TEXT =
  /\b(add to (cart|bag|basket)|buy now|in stock|available online|ships? (in|within|by|free)|free shipping|pick ?up (today|in store|available)|ready for pickup|available for (delivery|pickup|shipping)|get tickets|buy tickets|register now|reserve (a|your) spot|book now)\b/i;

// Works out from a product page whether the product can still be bought
export function availabilityFromHtml(html: string, status = 200, finalUrl = "", askedUrl = ""): Availability {
  if (status === 404 || status === 410) return "unavailable";
  // Sent somewhere else, like the home page or a search page: the product page is gone
  try {
    if (finalUrl && askedUrl) {
      const to = new URL(finalUrl);
      const from = new URL(askedUrl);
      if (to.pathname !== from.pathname && (to.pathname === "/" || /\/(search|en-ca\/?$|fr-ca\/?$|category|collections\/all)/i.test(to.pathname + to.search))) {
        return "unavailable";
      }
    }
  } catch {
    // ignore bad URLs
  }
  const meta = readMeta(html, ["product:availability", "og:availability", "availability"]);
  if (meta && GONE_META.test(meta)) return "unavailable";
  // Wording like "This item is no longer available" is clear, even if other products on the page are in stock
  if (GONE_TEXT.test(html)) return "unavailable";
  // Then the page's product data
  if (GONE_SCHEMA.test(html) && !OK_SCHEMA.test(html)) return "unavailable";
  if (OK_SCHEMA.test(html)) return "available";
  if (MAYBE_GONE_TEXT.test(html)) return "unavailable";
  if (meta) return "available";
  return "unknown";
}

// Gets the product photo, price and whether it's still for sale from the store page.
// Some big retailers block this, so it can come back "unknown".
async function getPagePreview(
  url: string
): Promise<{ image: string | null; price: number | null; availability: Availability; title: string | null; isProduct: boolean | null; status?: number }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WrapWise/1.0; student project)", Accept: "text/html" },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      redirect: "follow",
    });
    if (res.status === 404 || res.status === 410)
      return { image: null, price: null, availability: "unavailable", title: null, isProduct: null };
    if (!res.ok) return { image: null, price: null, availability: "unknown", title: null, isProduct: null, status: res.status };
    const html = (await res.text()).slice(0, 400000);

    const rawImage = readMeta(html, ["og:image", "og:image:secure_url", "twitter:image"]);
    const image = rawImage ? new URL(rawImage.replace(/&amp;/g, "&"), url).toString() : null;

    const rawPrice = readMeta(html, ["product:price:amount", "og:price:amount"]);
    const metaPrice = rawPrice ? parseFloat(rawPrice.replace(/[^0-9.]/g, "")) : null;
    const price = metaPrice && metaPrice > 0 ? metaPrice : jsonLdPrice(html);
    const isProduct = pageIsProduct(html);

    return {
      image,
      price,
      availability: availabilityFromHtml(html, res.status, res.url, url),
      title: cleanTitle(readMeta(html, ["og:title", "twitter:title"])),
      isProduct,
      status: res.status,
    };
  } catch {
    return { image: null, price: null, availability: "unknown", title: null, isProduct: null };
  }
}

// Big-retailer search. Only returns products that look like they can still be bought:
// - the live page says it's for sale (or at least doesn't say it isn't, and shows a price), or
// - the store blocks that check, and Tavily's copy of the page has a price and no "no longer available"
export async function searchTavily(
  query: string,
  domains: string[],
  max = 6
): Promise<{ products: Product[]; unavailable: number; dropped?: Record<string, unknown>[] }> {
  const key = process.env.TAVILY_API_KEY;
  if (!key || domains.length === 0)
    return { products: [], unavailable: 0, dropped: [{ reason: !key ? "no TAVILY_API_KEY" : "no domains" }] };

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        query,
        include_domains: domains,
        // Store blogs and reviews aren't products: skip them so the results are product pages
        exclude_domains: ["blog.bestbuy.ca"],
        max_results: Math.max(max, 10),
        search_depth: "basic",
        include_raw_content: true, // Tavily's copy of each page, used when the store blocks our check
      }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok)
      return { products: [], unavailable: 0, dropped: [{ reason: `tavily ${res.status}: ${(await res.text()).slice(0, 200)}` }] };
    const data = await res.json();
    const results: { title: string; url: string; content?: string; raw_content?: string | null }[] = data.results ?? [];

    // Only real product pages: no category, search or "shop all" pages
    const productResults = results.filter((r) => looksLikeProductUrl(r.url));
    const dropped: Record<string, unknown>[] = results
      .filter((r) => !looksLikeProductUrl(r.url))
      .map((r) => ({ title: r.title, url: r.url, reason: "not a product page" }));

    // Check every result's page at the same time
    const previews = await Promise.all(productResults.map((r) => getPagePreview(r.url)));
    // Pages we couldn't read ourselves (stores often block this): get Tavily's copy of them instead
    const needCopy = productResults.filter((r, i) => !(r.raw_content ?? "").trim() && (previews[i].price === null || previews[i].availability === "unknown"));
    const copies = await extractPages(needCopy.map((r) => r.url), key);

    const checked = await Promise.all(
      productResults.map(async (r, i) => {
        const preview = previews[i];
        const raw = (r.raw_content ?? "").trim() || copies.get(r.url) || "";
        const copy = `${r.content ?? ""} ${raw}`;
        // Price: the page's own data first. Page text is only a backup: a full copy of the page,
        // never the short search snippet (snippets often show shipping or promo amounts).
        const nameForPrice = cleanTitle(r.title) ?? titleFromUrl(r.url) ?? r.title;
        const fromText = titledPrice(raw, nameForPrice);
        const saleWas = fromText !== null ? saleWasFor(raw, nameForPrice, fromText) : undefined;
        // Best Buy and SportChek load the real price with scripts, and their page text is full of other
        // prices (sponsored items, marketplace sellers): a $72.99 headphone stand showed as $19.99. For
        // them, only a price from the page's own data counts; no price means the item is left out.
        const textPriceUnsafe = /(^|\.)(bestbuy\.ca|sportchek\.ca)$/i.test(siteOf(r.url));
        const price = preview.price ?? (textPriceUnsafe ? null : fromText);
        const title = preview.title ?? cleanTitle(r.title) ?? titleFromUrl(r.url);
        // A known product address beats a page that doesn't label itself as a product
        const knownProduct = Object.entries(PRODUCT_URL).some(([d, re]) => siteOf(r.url).endsWith(d) && re.test(r.url));
        if (knownProduct && preview.isProduct === false) preview.isProduct = null;

        let ok: boolean;
        if (!title || preview.isProduct === false) ok = false;
        else if (preview.availability === "unavailable") ok = false;
        else if (preview.availability === "available") ok = price !== null;
        // Couldn't read the live page: only trust it with a price, clear signs it can be bought
        // (like "Add to cart" or "In stock"), and no "gone" or "out of stock" words anywhere
        else
          ok =
            price !== null &&
            BUYABLE_TEXT.test(raw) &&
            !GONE_TEXT.test(copy) &&
            !MAYBE_GONE_TEXT.test(copy) &&
            !GONE_SCHEMA.test(copy) &&
            !/\b(discontinued|sold out|unavailable|out of stock|no longer)\b/i.test(copy);

        // A page listing many products (a category page like Lee Valley's "Pruning & Cutting Tools" or a
        // Purdys collection) has lots of prices and "Add to cart" buttons. Only a page we know is one
        // product (its own data says so, or a known product address) skips this check.
        const listing =
          !knownProduct &&
          preview.isProduct !== true &&
          ((raw.match(/\badd to (cart|bag|basket)\b/gi)?.length ?? 0) >= 3 ||
            new Set(raw.match(/\$\s?\d+(?:\.\d{2})/g) ?? []).size >= 8);
        if (listing) ok = false;

        // Counted as "no longer for sale" only when that's the reason it was dropped
        const gone = !ok && Boolean(title) && preview.isProduct !== false && price !== null;
        const product = {
          title: title ?? r.title,
          store: siteOf(r.url),
          price,
          // Sale shown only when the price we use is the one found next to a regular price
          ...(saleWas && price === fromText ? { wasPrice: saleWas } : {}),
          url: r.url,
          image: preview.image,
          source: "tavily",
          score: 1,
        } as Product;
        if (!ok) {
          const why = listing
            ? "page lists many products"
            : !title
            ? "no product title"
            : preview.isProduct === false
              ? "page isn't a product"
              : preview.availability === "unavailable"
                ? "live page says unavailable"
                : price === null
                  ? "no price found"
                  : GONE_TEXT.test(copy)
                    ? `gone words: ${copy.match(GONE_TEXT)?.[0]}`
                    : MAYBE_GONE_TEXT.test(copy)
                      ? `maybe-gone words: ${copy.match(MAYBE_GONE_TEXT)?.[0]}`
                      : !BUYABLE_TEXT.test(raw) && preview.availability !== "available"
                        ? "no sign it can be bought"
                      : GONE_SCHEMA.test(copy)
                        ? "schema out of stock"
                        : "discontinued word";
          dropped.push({ title: r.title, url: r.url, reason: why, page: preview.status ?? "error", availability: preview.availability, price, rawLength: raw.length, copied: copies.has(r.url) });
        }
        return { product, ok, gone };
      })
    );

    return {
      products: checked.filter((c) => c.ok).map((c) => c.product),
      unavailable: checked.filter((c) => c.gone).length,
      dropped,
    };
  } catch (err) {
    return { products: [], unavailable: 0, dropped: [{ reason: `error: ${err instanceof Error ? err.message : String(err)}` }] };
  }
}
