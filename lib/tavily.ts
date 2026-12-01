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
): Promise<{ image: string | null; price: number | null; availability: Availability }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WrapWise/1.0; student project)", Accept: "text/html" },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
      redirect: "follow",
    });
    if (res.status === 404 || res.status === 410) return { image: null, price: null, availability: "unavailable" };
    if (!res.ok) return { image: null, price: null, availability: "unknown" };
    const html = (await res.text()).slice(0, 400000);

    const rawImage = readMeta(html, ["og:image", "og:image:secure_url", "twitter:image"]);
    const image = rawImage ? new URL(rawImage.replace(/&amp;/g, "&"), url).toString() : null;

    const rawPrice = readMeta(html, ["product:price:amount", "og:price:amount"]);
    const price = rawPrice ? parseFloat(rawPrice.replace(/[^0-9.]/g, "")) : null;

    return {
      image,
      price: price && price > 0 ? price : null,
      availability: availabilityFromHtml(html, res.status, res.url, url),
    };
  } catch {
    return { image: null, price: null, availability: "unknown" };
  }
}

// Big-retailer search. Only returns products that look like they can still be bought:
// - the live page says it's for sale (or at least doesn't say it isn't, and shows a price), or
// - the store blocks that check, and Tavily's copy of the page has a price and no "no longer available"
export async function searchTavily(
  query: string,
  domains: string[],
  max = 6
): Promise<{ products: Product[]; unavailable: number }> {
  const key = process.env.TAVILY_API_KEY;
  if (!key || domains.length === 0) return { products: [], unavailable: 0 };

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
    if (!res.ok) return { products: [], unavailable: 0 };
    const data = await res.json();
    const results: { title: string; url: string; content?: string; raw_content?: string | null }[] = data.results ?? [];

    // Check every result's page at the same time
    const checked = await Promise.all(
      results.map(async (r) => {
        const match = r.content?.match(/\$\s?(\d[\d,]*(?:\.\d{2})?)/);
        const textPrice = match ? parseFloat(match[1].replace(/,/g, "")) : null;
        const preview = await getPagePreview(r.url);
        const price = preview.price ?? (textPrice && textPrice > 0 ? textPrice : null);
        const copy = `${r.content ?? ""} ${r.raw_content ?? ""}`;

        let ok: boolean;
        if (preview.availability === "unavailable") ok = false;
        else if (preview.availability === "available") ok = true;
        // Couldn't tell from the live page: trust it only with a price and no "gone" words anywhere
        else ok = price !== null && !GONE_TEXT.test(copy) && !MAYBE_GONE_TEXT.test(copy) && !GONE_SCHEMA.test(copy);

        const product = {
          title: r.title.split(" | ")[0].trim(),
          store: new URL(r.url).hostname.replace(/^www\./, ""),
          price,
          url: r.url,
          image: preview.image,
          source: "tavily",
          score: 1,
        } as Product;
        return { product, ok };
      })
    );

    return {
      products: checked.filter((c) => c.ok).map((c) => c.product),
      unavailable: checked.filter((c) => !c.ok).length,
    };
  } catch {
    return { products: [], unavailable: 0 };
  }
}
