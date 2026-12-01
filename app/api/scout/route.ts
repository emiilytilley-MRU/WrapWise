import { NextResponse } from "next/server";
import { SHOPIFY_STORES, TAVILY_RETAILERS, MIN_PRICE, PICKUP_RETAILERS, type Store } from "@/lib/stores";
import { DIGITAL_WORDS, hasWord, loadStores, matchStore, isSkippable, type Product } from "@/lib/shopify";
import { audienceLabel, audienceOf, wrongAudience, type Audience } from "@/lib/audience";
import { searchTavily } from "@/lib/tavily";
import { feedbackRules } from "@/lib/feedback";

export const maxDuration = 60;

const STORES_PER_IDEA = 6;
const MAX_TOTAL_STORES = 18;
const PRODUCTS_PER_IDEA = 4;
const MAX_TAVILY_SEARCHES = 3; // keeps credit use low
const SOLO_MIN_SHARE = 0.3; // items under 30% of the budget only show up in pairs
const MAX_PAIRS = 3;

type Idea = {
  interest: string;
  idea: string;
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  mustInclude?: string[];
  isDigital?: boolean;
};

type Bundle = { items: Product[]; total: number };

// Take one item from each list in turn, so every list is represented
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) if (list[i] !== undefined) out.push(list[i]);
  }
  return out;
}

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
      const variety = (a.store !== b.store ? 1 : 0) + (a.idea !== b.idea ? 2 : 0);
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
    const { plan, excludeUrls, skip, timing, gender, ageRange, occasion, feedback, lastMinute } = await req.json();

    // Don't-repeat memory: skip what they've already received, what was shown in earlier searches
    // for this occasion, and what the user hid. Each skip is counted so the results can say so.
    const urls = (list: unknown) => new Set<string>(Array.isArray(list) ? list.map(String) : []);
    const receivedUrls = urls(skip?.received);
    const shownUrls = urls(skip?.shown);
    const dislikedUrls = urls(skip?.disliked);
    for (const u of urls(excludeUrls)) if (!receivedUrls.has(u) && !dislikedUrls.has(u)) shownUrls.add(u);
    const skipped = { received: new Set<string>(), shown: new Set<string>(), disliked: new Set<string>() };
    const notExcluded = (p: { url: string }) => {
      const why = receivedUrls.has(p.url)
        ? "received"
        : dislikedUrls.has(p.url)
          ? "disliked"
          : shownUrls.has(p.url)
            ? "shown"
            : null;
      if (why) skipped[why].add(p.url);
      return why === null;
    };

    // Conditional: gifts they already received become a firm "no second one" rule (no second mug)
    const receivedItems: { title: string; url: string; store?: string }[] = Array.isArray(skip?.receivedItems)
      ? skip.receivedItems
      : [];
    const skipSameKind = feedbackRules(
      receivedItems.map((r) => ({ title: String(r.title ?? ""), url: String(r.url ?? ""), reason: "Already has it" })),
      gender,
      occasion
    );

    // Conditional: "Not for them" feedback becomes firm rules (no more mugs, nothing pricier, ...)
    const skipForFeedback = feedbackRules(Array.isArray(feedback) ? feedback : [], gender, occasion);
    let feedbackFiltered = 0;
    let unavailableFiltered = 0; // big-retailer pages that are discontinued or gone

    // Conditional: skip products made for a different gender or age group.
    // Checks the title, the store's tags and product type, and the link, not just the title.
    let genderFiltered = 0;
    const fits = (a: Audience) => wrongAudience(a, { gender, ageRange, occasion }) === null;
    const countRejected = () => {
      genderFiltered++;
    };
    // Conditional: last-minute mode leans on big retailers with in-store pickup, plus digital gifts.
    // It's on automatically when time is short, but the user can switch it on or off.
    const rush =
      typeof lastMinute === "boolean" ? lastMinute : timing?.urgency === "rush" || timing?.urgency === "late";
    const budgetMax: number = plan.budgetMax ?? 50;

    // Use the Profiler's gift ideas (or one general idea if there are none)
    let ideas: Idea[] =
      Array.isArray(plan.ideas) && plan.ideas.length > 0
        ? plan.ideas
        : [
            {
              interest: "",
              idea: "gift",
              searchTerms: plan.searchTerms ?? [],
              storeCategories: plan.storeCategories ?? [],
              isElectronics: Boolean(plan.isElectronics),
            },
          ];

    // Conditional: electronics ideas always include tech stores
    ideas = ideas.map((i) => {
      let cats = i.storeCategories.length > 0 ? i.storeCategories : ["home"];
      if (i.isElectronics && !cats.includes("tech")) cats = ["tech", ...cats];
      return { ...i, storeCategories: cats };
    });

    // Pick stores for each idea, then download each store only once
    // Skip stores that mainly sell to a different gender
    const fitsGender = (s: Store) =>
      !s.audience || (gender === "Man" ? s.audience === "men" : gender === "Woman" ? s.audience === "women" : true);
    const ideaStores: Store[][] = ideas.map((i) =>
      interleave(
        i.storeCategories.map((c) => SHOPIFY_STORES.filter((s) => s.category === c && fitsGender(s)))
      ).slice(0, STORES_PER_IDEA)
    );
    const uniqueStores = [...new Map(ideaStores.flat().map((s) => [s.domain, s])).values()].slice(0, MAX_TOTAL_STORES);
    const catalog = await loadStores(uniqueStores);

    // Search each idea separately
    const perIdea: Product[][] = ideas.map((idea, k) => {
      const found = ideaStores[k]
        .flatMap((s) =>
          matchStore(
            s,
            catalog.get(s.domain) ?? [],
            idea.searchTerms,
            budgetMax,
            idea.idea,
            idea.mustInclude ?? [],
            fits,
            countRejected
          )
        )
        .filter(notExcluded)
        .sort((a, b) => b.score - a.score);

      const perStore: Record<string, number> = {};
      const picked: Product[] = [];
      for (const p of found) {
        if ((perStore[p.store] ?? 0) >= 2) continue; // max 2 per store per idea
        perStore[p.store] = (perStore[p.store] ?? 0) + 1;
        picked.push(p);
        if (picked.length >= PRODUCTS_PER_IDEA) break;
      }
      return picked;
    });

    // Conditional: if an idea found fewer than 2 products (or it's electronics),
    // search the big retailers for that idea with Tavily
    // In last-minute mode, digital ideas (gift cards, classes) go first: small shops can't send those
    const needsTavily = ideas
      .map((idea, k) => ({ idea, k, digital: rush && Boolean(idea.isDigital) }))
      .filter(({ idea, k, digital }) => rush || digital || perIdea[k].length < 2 || idea.isElectronics)
      .sort((a, b) => Number(b.digital) - Number(a.digital))
      .slice(0, rush ? MAX_TAVILY_SEARCHES + 1 : MAX_TAVILY_SEARCHES);

    await Promise.all(
      needsTavily.map(async ({ idea, k, digital }) => {
        const domains = [...new Set(idea.storeCategories.flatMap((c) => TAVILY_RETAILERS[c] ?? []))];
        const query = digital ? idea.idea : rush ? `${idea.idea} in store pickup` : idea.idea;
        // Conditional: big-retailer results are only kept if they're still for sale
        const found = await searchTavily(query, domains, 5);
        unavailableFiltered += found.unavailable;
        const extra = found.products
          .filter(
            (p) =>
              notExcluded(p) &&
              !isSkippable(p.title, digital) &&
              ((idea.mustInclude ?? []).length === 0 ||
                (idea.mustInclude ?? []).some((w) => hasWord(`${p.title} ${p.url}`, w))) &&
              (p.price === null || (p.price >= MIN_PRICE && p.price <= budgetMax))
          )
          .map((p) => ({ p, a: audienceOf({ title: p.title, url: p.url }) }))
          .filter(({ a }) => {
            if (fits(a)) return true;
            countRejected();
            return false;
          })
          .slice(0, 3)
          .map(({ p, a }) => {
            // Badges: digital gifts can be sent right away; big retailers offer in-store pickup
            const fast: Product["fast"] =
              rush && (digital || DIGITAL_WORDS.test(p.title))
                ? "digital"
                : rush && PICKUP_RETAILERS.has(p.store)
                  ? "pickup"
                  : undefined;
            return { ...p, idea: idea.idea, audience: audienceLabel(a), ...(fast ? { fast } : {}) };
          });
        // In a rush, put big-retailer results first
        if (rush) perIdea[k].unshift(...extra);
        else perIdea[k].push(...extra);
      })
    );

    // Combine so every idea is represented, with no duplicates
    const seen = new Set<string>();
    const combined = interleave(perIdea);
    const all = combined
      .filter((p) => {
        if (!skipSameKind(p)) return true;
        skipped.received.add(p.url);
        return false;
      })
      .filter((p) => {
        if (!skipForFeedback(p)) return true;
        feedbackFiltered++;
        return false;
      })
      .filter((p) => {
        if (seen.has(p.url)) return false;
        seen.add(p.url);
        return true;
      })
      .map((p) =>
        rush && p.source === "shopify" ? { ...p, shipNote: "Ships from a small online shop. Check delivery time." } : p
      );

    const bundles = makeBundles(all.filter((p) => p.source === "shopify"), budgetMax);
    const singles = all.filter((p) => p.price === null || p.price >= budgetMax * SOLO_MIN_SHARE);
    // Cheaper items aren't shown alone, but the Curator can use them in themed gift sets
    const extras = all.filter((p) => p.price !== null && p.price < budgetMax * SOLO_MIN_SHARE);

    return NextResponse.json({
      products: singles,
      bundles,
      extras,
      usedTavily: needsTavily.length > 0,
      stats: {
        storesSearched: uniqueStores.length,
        productsFound: all.length,
        usedBigRetailers: needsTavily.length > 0,
        rush,
        genderFiltered,
        feedbackFiltered,
        unavailableFiltered,
        skipped: {
          received: skipped.received.size,
          shown: skipped.shown.size,
          disliked: skipped.disliked.size + feedbackFiltered,
        },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Product Scout failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
