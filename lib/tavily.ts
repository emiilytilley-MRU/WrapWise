import type { Product } from "@/lib/shopify";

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

    return (data.results ?? []).map((r: { title: string; url: string; content?: string }) => {
      const match = r.content?.match(/\$\s?(\d[\d,]*(?:\.\d{2})?)/);
      return {
        title: r.title,
        store: new URL(r.url).hostname.replace(/^www\./, ""),
        price: match ? parseFloat(match[1].replace(/,/g, "")) : null,
        url: r.url,
        image: null,
        source: "tavily",
        score: 1,
      } as Product;
    });
  } catch {
    return [];
  }
}