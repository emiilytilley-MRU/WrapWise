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

// Try to get the product photo (and price) that the store page shares for link previews.
// Some big retailers block this, so it quietly gives up and the card shows a placeholder.
async function getPagePreview(url: string): Promise<{ image: string | null; price: number | null }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WrapWise/1.0; student project)", Accept: "text/html" },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    if (!res.ok) return { image: null, price: null };
    const html = (await res.text()).slice(0, 300000);

    const rawImage = readMeta(html, ["og:image", "og:image:secure_url", "twitter:image"]);
    const image = rawImage ? new URL(rawImage.replace(/&amp;/g, "&"), url).toString() : null;

    const rawPrice = readMeta(html, ["product:price:amount", "og:price:amount"]);
    const price = rawPrice ? parseFloat(rawPrice.replace(/[^0-9.]/g, "")) : null;

    return { image, price: price && price > 0 ? price : null };
  } catch {
    return { image: null, price: null };
  }
}

export async function searchTavily(query: string, domains: string[], max = 6): Promise<Product[]> {
  const key = process.env.TAVILY_API_KEY;
  if (!key || domains.length === 0) return [];

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, include_domains: domains, max_results: max, search_depth: "basic" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const results: { title: string; url: string; content?: string }[] = data.results ?? [];

    // Look up photos for all results at the same time
    return await Promise.all(
      results.map(async (r) => {
        const match = r.content?.match(/\$\s?(\d[\d,]*(?:\.\d{2})?)/);
        const textPrice = match ? parseFloat(match[1].replace(/,/g, "")) : null;
        const preview = await getPagePreview(r.url);
        return {
          title: r.title.split(" | ")[0].trim(),
          store: new URL(r.url).hostname.replace(/^www\./, ""),
          price: preview.price ?? textPrice,
          url: r.url,
          image: preview.image,
          source: "tavily",
          score: 1,
        } as Product;
      })
    );
  } catch {
    return [];
  }
}
