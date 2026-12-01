// Checks every small shop in lib/stores.ts: does it still share its products, and how fast?
// Run it with:  npm run check-stores
// A shop marked "NOT WORKING" or "SLOW" should be removed or swapped, so searches stay fast.

import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../lib/stores.ts", import.meta.url), "utf8");
const shopifyPart = source.slice(source.indexOf("SHOPIFY_STORES"), source.indexOf("TAVILY_RETAILERS"));
const stores = [...shopifyPart.matchAll(/name:\s*"([^"]+)",\s*domain:\s*"([^"]+)",\s*category:\s*"([^"]+)"/g)].map(
  ([, name, domain, category]) => ({ name, domain, category })
);

console.log(`Checking ${stores.length} shops...\n`);

const results = await Promise.all(
  stores.map(async (s) => {
    const start = Date.now();
    try {
      const res = await fetch(`https://${s.domain}/products.json?limit=250`, { signal: AbortSignal.timeout(8000) });
      const ms = Date.now() - start;
      if (!res.ok) return { ...s, status: "NOT WORKING", detail: `HTTP ${res.status}`, ms };
      const data = await res.json();
      const count = Array.isArray(data.products) ? data.products.length : 0;
      if (count === 0) return { ...s, status: "NOT WORKING", detail: "no products shared", ms };
      return { ...s, status: ms > 4000 ? "SLOW" : "OK", detail: `${count}${count === 250 ? "+" : ""} products`, ms };
    } catch (err) {
      return { ...s, status: "NOT WORKING", detail: err.name === "TimeoutError" ? "timed out" : "not reachable", ms: Date.now() - start };
    }
  })
);

for (const r of results.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))) {
  console.log(`${r.status.padEnd(12)} ${r.category.padEnd(10)} ${r.name.padEnd(28)} ${r.detail.padEnd(20)} ${(r.ms / 1000).toFixed(1)}s`);
}
const bad = results.filter((r) => r.status !== "OK");
console.log(`\n${results.length - bad.length} OK, ${bad.length} to look at.`);
