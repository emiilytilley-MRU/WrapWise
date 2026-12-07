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
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .split(/ \| | - (Best Buy|Canadian Tire|Staples|Sephora|Indigo|Sport Chek|London Drugs)\b/i)[0]
    .trim();
  if (t.length < 4 || BAD_TITLE.test(t)) return null;
  return t;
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
        max_results: max,
        search_depth: "basic",
        include_raw_content: true, // Tavily's copy of each page, used when the store blocks our check
      }),
      signal: AbortSignal.timeout(10000),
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
    const checked = await Promise.all(
      productResults.map(async (r) => {
        const preview = await getPagePreview(r.url);
        const copy = `${r.content ?? ""} ${r.raw_content ?? ""}`;
        // Price: the page's own data first. Page text is only a backup: Tavily's copy of the
        // whole page, never the short search snippet (snippets often show shipping or promo amounts).
        const fromText = textPrice(r.raw_content ?? "");
        const price = preview.price ?? fromText;
        const title = preview.title ?? cleanTitle(r.title);

        let ok: boolean;
        if (!title || preview.isProduct === false) ok = false;
        else if (preview.availability === "unavailable") ok = false;
        else if (preview.availability === "available") ok = price !== null;
        // Couldn't read the live page: only trust it with a price, clear signs it can be bought
        // (like "Add to cart" or "In stock"), and no "gone" or "out of stock" words anywhere
        else
          ok =
            price !== null &&
            BUYABLE_TEXT.test(r.raw_content ?? "") &&
            !GONE_TEXT.test(copy) &&
            !MAYBE_GONE_TEXT.test(copy) &&
            !GONE_SCHEMA.test(copy) &&
            !/\b(discontinued|sold out|unavailable|out of stock|no longer)\b/i.test(copy);

        // Counted as "no longer for sale" only when that's the reason it was dropped
        const gone = !ok && Boolean(title) && preview.isProduct !== false && price !== null;
        const product = {
          title: title ?? r.title,
          store: siteOf(r.url),
          price,
          url: r.url,
          image: preview.image,
          source: "tavily",
          score: 1,
        } as Product;
        if (!ok) {
          const why = !title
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
                      : !BUYABLE_TEXT.test(r.raw_content ?? "") && preview.availability !== "available"
                        ? "no sign it can be bought"
                      : GONE_SCHEMA.test(copy)
                        ? "schema out of stock"
                        : "discontinued word";
          dropped.push({ title: r.title, url: r.url, reason: why, page: preview.status ?? "error", availability: preview.availability, price, rawLength: (r.raw_content ?? "").length });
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
