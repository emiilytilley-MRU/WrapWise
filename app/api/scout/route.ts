import { NextResponse } from "next/server";
import { SHOPIFY_STORES, TAVILY_RETAILERS, MIN_PRICE, PICKUP_RETAILERS, type Store } from "@/lib/stores";
import { DIGITAL_WORDS, MIN_MATCH_SCORE, PAGE_SIZE, hasWord, hasThemeWord, loadStores, matchScore, matchStore, isSkippable, searchStore, storeQueries, themeWords, type Product } from "@/lib/shopify";
import { audienceLabel, audienceOf, wrongAudience, type Audience } from "@/lib/audience";
import { searchTavily } from "@/lib/tavily";
import { feedbackRules, productType } from "@/lib/feedback";
import { isSpecificRequest, wantsExperiences } from "@/lib/directions";

export const maxDuration = 60;

// Normal search vs. the automatic top-up ("widen"), which runs only when too few gifts pass review
// perStore: the most products any one store can have in a search's results (keeps them varied)
const NORMAL = { storesPerIdea: 6, maxStores: 24, perIdea: 5, perStore: 3, soloShare: 0.3 };
const WIDE = { storesPerIdea: 99, maxStores: 30, perIdea: 8, perStore: 4, soloShare: 0.15 };
const EXPERIENCE_SITES = ["eventbrite.ca", "ticketmaster.ca"];
// Big-retailer searches per run (each uses Tavily credits): one per gift idea, each looking at only the
// 1-2 best-fit big-box stores. Small Canadian shops still come first in the results.
const MAX_TAVILY_SEARCHES = 9;
const BIG_STORES_PER_IDEA = 2;
const MAX_TAVILY_SEARCHES_RUSH = 6;
const PAGE_2_TIMEOUT_MS = 4500; // extra store products must never make the search much slower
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
    const { plan, excludeUrls, skip, timing, gender, ageRange, occasion, feedback, lastMinute, widen, request, debug } =
      await req.json();
    const debugLog: Record<string, unknown>[] = [];
    // The user typed something specific this time (the feedback button's request doesn't count)
    const specific = isSpecificRequest(request);
    // "Experience gifts": classes, tickets and passes are searched like last-minute digital gifts
    const experiences = wantsExperiences(request);
    // Conditional: the top-up pass looks wider (every store in the category, more products, cheaper items alone)
    const cfg = widen ? WIDE : NORMAL;

    // Don't-repeat memory: skip what they've already received, what the user hid and what's already
    // saved. Gifts shown in earlier searches are NOT skipped: they're ranked below new finds, so using
    // WrapWise more gives better results, never fewer. Each skip is counted so the results can say so.
    const urls = (list: unknown) => new Set<string>(Array.isArray(list) ? list.map(String) : []);
    const receivedUrls = urls(skip?.received);
    const shownUrls = urls(skip?.shown);
    const dislikedUrls = urls(skip?.disliked);
    for (const u of urls(excludeUrls)) if (!receivedUrls.has(u) && !dislikedUrls.has(u)) shownUrls.add(u);
    // Saved (♡) and "More like this" gifts: never show the exact same item again
    const savedItems: { title: string; url: string }[] = Array.isArray(skip?.saved) ? skip.saved : [];
    const sameName = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const savedNames = new Set(savedItems.map((x) => sameName(String(x.title ?? ""))).filter(Boolean));
    for (const x of savedItems) if (x?.url && !receivedUrls.has(String(x.url))) shownUrls.add(String(x.url));
    // ...and at most 2 products of the same kind as a saved gift, so one kind never takes over
    const savedTypes = new Set(
      savedItems.map((x) => productType(String(x.title ?? ""))).filter((t): t is string => Boolean(t))
    );
    // Stores the user saved or liked gifts from: their products rank a little higher
    const tasteStores = new Set(
      savedItems.map((x) => String((x as { store?: string }).store ?? "")).filter(Boolean)
    );
    const seenUrls = urls(skip?.seen);
    // New finds first, then new finds from other stores, then gifts shown in earlier searches
    const tier = (p: { url: string; store: string }) => (seenUrls.has(p.url) ? 2 : tasteStores.has(p.store) ? 0 : 1);
    const markSeen = <T extends { url: string }>(p: T): T => (seenUrls.has(p.url) ? { ...p, seen: true } : p);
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
    const skipForFeedback = feedbackRules(Array.isArray(feedback) ? feedback : [], gender, occasion, plan?.budgetMax);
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
      ).slice(0, cfg.storesPerIdea)
    );
    const uniqueStores = [...new Map(ideaStores.flat().map((s) => [s.domain, s])).values()].slice(0, cfg.maxStores);
    // The top-up asks for both pages at once; a normal search starts with page 1 only
    const [catalog, widePage2] = await Promise.all([
      loadStores(uniqueStores),
      widen ? loadStores(uniqueStores, 2, PAGE_2_TIMEOUT_MS) : Promise.resolve(new Map()),
    ]);
    for (const [domain, items] of widePage2) catalog.set(domain, [...(catalog.get(domain) ?? []), ...items]);

    // Each store's own search reaches the whole catalogue (the product list above is only the newest
    // 250), so ideas like "desk mat" find real desk mats. To keep requests low (stores block servers that
    // ask too much), it's only used for ideas the product lists didn't cover: 1 search phrase, the idea's
    // top 3 stores.
    // An idea counts as covered only with 4+ matches; thin ideas (1-3 matches) search the stores too,
    // so results have enough to choose from
    const covered = (k: number) =>
      ideaStores[k].reduce(
        (n, s) =>
          n +
          (catalog.get(s.domain) ?? []).filter(
            (p) =>
              // Themed ideas ("Oilers hoodie") only count products with the theme in the name, so 500
              // plain hoodies don't stop the store search from finding the Oilers ones
              themeWords(ideas[k].idea, ideas[k].mustInclude ?? []).every((w) => hasThemeWord(`${p.title} ${p.product_type ?? ""}`, w)) &&
              matchScore(ideas[k].searchTerms, p.title.toLowerCase(), `${p.product_type ?? ""} ${Array.isArray(p.tags) ? p.tags.join(" ") : p.tags ?? ""}`.toLowerCase()) >= MIN_MATCH_SCORE
          ).length,
        0
      ) >= 4;
    const searched = await Promise.all(
      ideas.flatMap((idea, k) =>
        covered(k)
          ? []
          : ideaStores[k].slice(0, themeWords(idea.idea, idea.mustInclude ?? []).length > 0 ? 6 : 4).flatMap((s) =>
              storeQueries(idea.idea, idea.searchTerms)
                .slice(0, 1)
                .map(async (term) => [s.domain, await searchStore(s, term)] as const)
            )
      )
    );
    for (const [domain, items] of searched) {
      if (items.length === 0) continue;
      const have = new Set((catalog.get(domain) ?? []).map((p) => p.handle));
      catalog.set(domain, [...(catalog.get(domain) ?? []), ...items.filter((p) => !have.has(p.handle))]);
    }
    const allowed = new Set(uniqueStores.map((s) => s.domain));

    // Search one idea across its stores, best matches first, at most 2 per store
    const searchIdea = (k: number): Product[] => {
      const idea = ideas[k];
      const found = ideaStores[k]
        .filter((s) => allowed.has(s.domain))
        .flatMap((s) =>
          matchStore(
            s,
            catalog.get(s.domain) ?? [],
            idea.searchTerms,
            budgetMax,
            idea.idea,
            themeWords(idea.idea, idea.mustInclude ?? []),
            fits,
            countRejected
          )
        )
        .filter(notExcluded)
        .map(markSeen)
        .sort((a, b) => tier(a) - tier(b) || b.score - a.score);
      const perStore: Record<string, number> = {};
      const picked: Product[] = [];
      for (const p of found) {
        if ((perStore[p.store] ?? 0) >= 2) continue;
        perStore[p.store] = (perStore[p.store] ?? 0) + 1;
        picked.push(p);
        if (picked.length >= cfg.perIdea) break;
      }
      return picked;
    };
    const perIdea: Product[][] = ideas.map((_, k) => searchIdea(k));

    // Conditional: ideas that found fewer than 2 products ("thin") get two extra chances, run at the
    // same time so they add almost no waiting: the stores' next 250 products, and the big retailers.
    const thin = new Set(ideas.map((_, k) => k).filter((k) => perIdea[k].length < 2));

    // In last-minute mode, digital ideas (gift cards, classes) go first: small shops can't send those
    const needsTavily = ideas
      .map((idea, k) => ({ idea, k, digital: (rush || experiences) && Boolean(idea.isDigital) }))
      // Every idea gets a big-box search (1-2 stores each), alongside the small shops
      // (The top-up search for thin results skips big-box stores: they were already searched once,
      // and searching them again only made searches slower)
      // The top-up searches big stores too, but only for the few ideas it's given
      .filter(() => !widen || ideas.length <= 4)
      .sort((a, b) => Number(b.digital) - Number(a.digital))
      .slice(0, rush ? MAX_TAVILY_SEARCHES_RUSH : MAX_TAVILY_SEARCHES);

    // Page 2, only for stores that thin ideas use and whose page 1 was full
    const page2Stores = widen
      ? []
      : [...new Map([...thin].flatMap((k) => ideaStores[k]).map((st) => [st.domain, st])).values()].filter(
          (st) => allowed.has(st.domain) && (catalog.get(st.domain)?.length ?? 0) >= PAGE_SIZE
        );

    const tavilyExtra: Product[][] = ideas.map(() => []);
    await Promise.all([
      page2Stores.length > 0
        ? loadStores(page2Stores, 2, PAGE_2_TIMEOUT_MS).then((more) => {
            for (const [domain, items] of more) catalog.set(domain, [...(catalog.get(domain) ?? []), ...items]);
          })
        : Promise.resolve(),
      ...needsTavily.map(async ({ idea, k, digital }) => {
        const domains = [
          ...new Set([
            // At most 2 big-box stores per gift idea: the best fit for its main category
            ...interleave(idea.storeCategories.map((c) => TAVILY_RETAILERS[c] ?? [])).slice(0, BIG_STORES_PER_IDEA),
            // Classes, workshops and tickets live on event sites, not shops
            ...(digital && /class|lesson|workshop|ticket|pass|experience|course/i.test(idea.idea) ? EXPERIENCE_SITES : []),
          ]),
        ];
        // Search for the product itself. (Adding "in store pickup" pulled store-info and category pages
        // instead of products.) Big retailers get the pickup badge below.
        const query = idea.idea;
        // Conditional: big-retailer results are only kept if they're still for sale
        const found = await searchTavily(query, domains, 8);
        unavailableFiltered += found.unavailable;
        if (debug) debugLog.push({ idea: idea.idea, query, domains, kept: found.products.map((p) => `${p.title} | $${p.price}`), dropped: found.dropped });
        tavilyExtra[k] = found.products
          .filter(
            (p) =>
              notExcluded(p) &&
              !isSkippable(p.title, digital) &&
              (themeWords(idea.idea, idea.mustInclude ?? []).length === 0 ||
                themeWords(idea.idea, idea.mustInclude ?? []).some((w) => hasThemeWord(`${p.title} ${p.url}`, w))) &&
              (p.price === null || (p.price >= MIN_PRICE && p.price <= budgetMax))
          )
          .map((p) => ({ p, a: audienceOf({ title: p.title, url: p.url }) }))
          .filter(({ a }) => {
            if (fits(a)) return true;
            countRejected();
            return false;
          })
          .sort((x, y) => tier(x.p) - tier(y.p))
          .slice(0, 3)
          .map(({ p, a }) => {
            // Badges: digital gifts can be sent right away; big retailers offer in-store pickup
            const fast: Product["fast"] =
              rush && (digital || DIGITAL_WORDS.test(p.title))
                ? "digital"
                : rush && PICKUP_RETAILERS.has(p.store)
                  ? "pickup"
                  : undefined;
            return { ...markSeen(p), idea: idea.idea, audience: audienceLabel(a), ...(fast ? { fast } : {}) };
          });
      }),
    ]);

    // Thin ideas are searched again now that their stores' page 2 is in
    if (page2Stores.length > 0) for (const k of thin) perIdea[k] = searchIdea(k);
    // In a rush, big-retailer results go first
    for (let k = 0; k < ideas.length; k++) {
      if (rush) perIdea[k].unshift(...tavilyExtra[k]);
      else perIdea[k].push(...tavilyExtra[k]);
    }

    // Combine so every idea is represented, with no duplicates, and no store taking over the results
    const seen = new Set<string>();
    const sameKindAsSaved: Record<string, number> = {};
    const anyKind: Record<string, number> = {};
    const fromStore: Record<string, number> = {};
    const combined = interleave(perIdea).filter((p) => {
      fromStore[p.store] = (fromStore[p.store] ?? 0) + 1;
      return fromStore[p.store] <= cfg.perStore;
    });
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
      .filter((p) => {
        // Same product as a saved one, under a different link
        if (savedNames.has(sameName(p.title))) {
          skipped.shown.add(p.url);
          return false;
        }
        const type = productType(p.title);
        if (!type || !savedTypes.has(type)) return true;
        sameKindAsSaved[type] = (sameKindAsSaved[type] ?? 0) + 1;
        // ...unless the user asked for something specific this time (like "more keycaps")
        return specific || sameKindAsSaved[type] <= 2;
      })
      .filter((p) => {
        // Any one kind of product: at most 3 in the results, so one kind never fills them
        if (specific) return true;
        const type = productType(p.title);
        if (!type) return true;
        anyKind[type] = (anyKind[type] ?? 0) + 1;
        return anyKind[type] <= 3;
      })
      .map((p) =>
        rush && p.source === "shopify"
          ? {
              ...p,
              shipNote: p.bigStore
                ? "Check shipping and in-store pickup on their site."
                : "Ships from a small online shop. Check delivery time.",
            }
          : p
      );

    const bundles = makeBundles(all.filter((p) => p.source === "shopify"), budgetMax);
    const singles = all.filter((p) => p.price === null || p.price >= budgetMax * cfg.soloShare);
    // Cheaper items aren't shown alone, but the Curator can use them in themed gift sets
    const extras = all.filter((p) => p.price !== null && p.price < budgetMax * cfg.soloShare);

    if (debug) {
      // Check how a few stores answer right now (status codes), to spot rate limits or blocks
      const probe = await Promise.all(
        uniqueStores.slice(0, 4).flatMap((st) => [
          fetch(`https://${st.domain}/products.json?limit=1`, { signal: AbortSignal.timeout(5000) })
            .then((r) => `${st.domain} products.json ${r.status}`)
            .catch((e) => `${st.domain} products.json error ${e instanceof Error ? e.message : e}`),
          fetch(`https://${st.domain}/search/suggest.json?q=gift&resources[type]=product`, { signal: AbortSignal.timeout(5000) })
            .then((r) => `${st.domain} suggest ${r.status}`)
            .catch((e) => `${st.domain} suggest error ${e instanceof Error ? e.message : e}`),
        ])
      );
      const w = String(debug === true ? "" : debug).toLowerCase();
      const samples = w
        ? [...catalog.entries()].flatMap(([d, items]) =>
            items
              .filter((p) => p.title.toLowerCase().includes(w))
              .slice(0, 3)
              .map((p) => `${d} | ${p.title} | variants ${JSON.stringify(p.variants?.slice(0, 1))} | images ${p.images?.length ?? 0}`)
          )
        : [];
      debugLog.push({ probe, catalogSizes: [...catalog.entries()].map(([d, items]) => `${d}: ${items.length}`), samples });
    }
    return NextResponse.json({
      ...(debug ? { debug: debugLog } : {}),
      products: singles,
      bundles,
      extras,
      usedTavily: needsTavily.length > 0,
      stats: {
        storesSearched: uniqueStores.length,
        extraPages: widen ? uniqueStores.length : page2Stores.length,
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
