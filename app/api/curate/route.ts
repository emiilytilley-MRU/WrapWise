import { NextResponse } from "next/server";
import { askGemini, s } from "@/lib/gemini";
import type { Product } from "@/lib/shopify";
import { detailHint, relationshipLabel } from "@/lib/occasions";
import { productType } from "@/lib/feedback";
import { SHOPIFY_STORES } from "@/lib/stores";
import { DIRECTION_RULES, isSpecificRequest, wantsCheaper, wantsExperiences } from "@/lib/directions";

export const maxDuration = 60;

type Bundle = { items: Product[]; total: number };
type Review = { id: number; score: number; keep: boolean; note?: string; why?: string };

const MAX_WHY_WORDS = 25;
// Top picks: up to 5, at least 3 when there are enough different gifts
const MAX_PICKS = 5;
const MIN_SCORE = 5; // review score (out of 10) a product needs to be shown

// Lines that could be said about any gift, so they don't count as a real "why"
const GENERIC_WHY = /\b(great gift for anyone|perfect for anyone|anyone would love|great for everyone|a great gift|perfect gift|must-have)\b/i;

// Keeps a "Why this gift" note short and personal, or returns "" if it isn't
function cleanWhy(text: unknown): string {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!t || GENERIC_WHY.test(t)) return "";
  // Notes can be shared with family: never mention the user's saved list, likes or past searches
  if (/\b(previously saved|saved (these|this|it|them)|you saved|on (his|her|their|your) (saved|list)|liked (these|this|it)|earlier search)/i.test(t)) return "";
  const words = t.split(" ");
  if (words.length <= MAX_WHY_WORDS + 3) return t;
  return `${words.slice(0, MAX_WHY_WORDS).join(" ").replace(/[,;:]$/, "")}.`;
}

export async function POST(req: Request) {
  try {
    const { person, plan, products, bundles, extras } = (await req.json()) as {
      person: Record<string, unknown>;
      plan: { summary: string; budgetMax: number; ideas?: { idea: string; interest: string; storeCategories?: string[] }[] };
      products: Product[];
      bundles: Bundle[];
      extras?: Product[];
    };

    // Put every product (single ideas, cheaper extras, pair items) in one list, no duplicates
    const items: Product[] = [];
    const seen = new Set<string>();
    for (const p of [...(products ?? []), ...(extras ?? []), ...(bundles ?? []).flatMap((b) => b.items)]) {
      if (!seen.has(p.url)) {
        seen.add(p.url);
        items.push(p);
      }
    }
    if (items.length === 0) {
      return NextResponse.json({ intro: "", picks: [], pair: null, sets: [], fallback: true });
    }
    // Variety: at most 3 of any one kind of product go to review (the best-ranked ones), so one kind
    // can't fill the results. Skipped when the user asked for something specific.
    {
      if (!isSpecificRequest(person.request)) {
        const perKind: Record<string, number> = {};
        const varied = items.filter((p) => {
          const k = productType(p.title);
          if (!k) return true;
          perKind[k] = (perKind[k] ?? 0) + 1;
          return perKind[k] <= 3;
        });
        items.splice(0, items.length, ...varied);
      }
    }

    const list = items
      .map(
        (p, i) =>
          `${i}. ${p.title} | ${p.store} | ${p.price !== null ? `$${p.price.toFixed(2)}` : "price unknown"} | made for: ${
            p.audience ?? "not stated"
          } | idea: ${p.idea ?? "general"}${p.fast ? ` | fast: ${p.fast}` : ""}${p.seen ? " | seen before" : ""}`
      )
      .join("\n");

    const request = String(person.request ?? "").trim();
    // The user typed something specific (the feedback button's request doesn't count)
    const specificAsk = isSpecificRequest(request);
    const cheapAsked = wantsCheaper(request);
    const experienceAsked = wantsExperiences(request);
    const timing = person.timing as { urgency: string; needBy: string } | null;
    // Conditional: last-minute mode (automatic when time is short, or switched on by the user)
    const lastMinute =
      typeof person.lastMinute === "boolean"
        ? person.lastMinute
        : Boolean(timing && (timing.urgency === "rush" || timing.urgency === "late"));
    const allFeedback = (Array.isArray(person.feedback) ? person.feedback : []) as {
      title: string;
      reason: string;
      kind?: string;
    }[];
    const feedback = allFeedback.filter((f) => f.kind !== "like");
    const received = (Array.isArray(person.received) ? person.received : []).slice(0, 20).map(String);
    const wishes: string[] = (Array.isArray(person.wishes) ? person.wishes : [])
      .map((w: { text?: string }) => String(w?.text ?? "").trim())
      .filter(Boolean)
      .slice(0, 10);
    const liked = allFeedback.filter((f) => f.kind === "like");
    const taste: string[] = Array.isArray(person.taste)
      ? (person.taste as unknown[]).map(String).slice(0, 15)
      : liked.slice(-10).map((f) => f.title);
    const feedbackText =
      (feedback.length
        ? `\nGifts the user said were NOT right for them (avoid anything similar): ${feedback
            .slice(-10)
            .map((f) => `${f.title} (${f.reason})`)
            .join("; ")}`
        : "") +
      (taste.length
        ? `\nGifts the user saved or marked "More like this" for them (their taste): ${taste.join("; ")}. This is a light hint about their taste, never a reason to drop a product in review. When picking the top 3: at most 1 may be the same kind of product, and only if it's clearly different from these; the others still cover different interests.`
        : "");
    const about = `Name: ${person.name}
Relationship: ${relationshipLabel(String(person.relationship ?? ""), person.relationship_detail as string | null)}${
      detailHint(person.relationship_detail as string | null) ? ` (${detailHint(person.relationship_detail as string | null)})` : ""
    }
Age range: ${person.age_range ?? "not given"}
Gender: ${person.gender ?? "not given"}
Occasion: ${person.occasion}
Interests: ${person.interests ?? "not given"}${
      wishes.length ? `\nWish list (things they said they want or need; favour products that match these): ${wishes.join("; ")}` : ""
    }
Dislikes: ${person.dislikes ?? "none"}
Budget: up to $${plan.budgetMax} CAD${request ? `\nWhat the user wants this time: ${request}${DIRECTION_RULES[request] ? ` (${DIRECTION_RULES[request]})` : ""}` : ""}${
      lastMinute
        ? `\nTime (last-minute mode): needed ${timing ? `by ${timing.needBy}, ` : ""}very soon. Prefer products marked "fast: pickup" or "fast: digital", and big retailers (store names ending in .ca or .com) over small online shops. Gift cards, e-gift cards, classes and experiences are fine here when they clearly connect to one of their interests.`
        : ""
    }${feedbackText}${
      received.length
        ? `\nGifts they already received before (never pick the same kind of item again): ${received.join("; ")}`
        : ""
    }`;

    // Conditional: gender is a hard rule, not a preference
    const gender = String(person.gender ?? "");
    const genderRule =
      gender === "Man"
        ? `Hard rule: they are a man. Any product made for women (women's or ladies' clothing, dresses, skirts, bras, leggings, purses, makeup, women's jewellery, "for her" gifts, or "made for: women") gets keep: false and a score of 1. If the name doesn't say, only keep it if it's clearly something a man would use.`
        : gender === "Woman"
          ? `Hard rule: they are a woman. Any product made for men (men's clothing, beard care, "for him" gifts, or "made for: men") gets keep: false and a score of 1.`
          : gender === "Non-binary"
            ? `They are non-binary. Prefer gender-neutral products. Set keep to false for anything strongly marketed to one gender ("for her", "for him", "men's", "women's").`
            : "";

    // Agent 3: Review Analyst — checks every product for fit
    const reviewPrompt = `You are the Review Analyst agent for WrapWise, a Canadian gift-finding app.
Review each product as a gift for this person. Be strict: only great, personal gifts should pass.

${about}

Products:
${list}

${genderRule}
Score each product from 1 to 10. A high score means it is clearly connected to one of their interests or wish list items and they would be excited to unwrap it.
Judge only what the product name actually says. Don't imagine features that aren't in the name (a plain sweater is not hockey gear, even if a hockey fan could wear it).
Clothing is a good gift when it suits their style, interests or gender (sweaters, hoodies, scarves, toques, jackets). Only shoes and fitted items with tricky sizing (like jeans or dress shirts) score a little lower, unless their interests are about fashion.
Variety is good: never mark a product down just because it's a different kind of gift than the others.
A product whose type plainly belongs to one of their interests IS connected, even if it's simple: a desk mat, mouse pad, wrist rest or headphone stand for "desk setup" or "PC gaming", keycaps for "mechanical keyboards", a chalk bag for "rock climbing". Keep these unless another rule below applies. When in doubt, keep it: the Gift Curator picks the best ones later.
Set "keep" to false if the product:
- isn't connected to their interests, wish list, style or what the user wants this time, based on its name (plain basics with nothing special, like a plain headband or plain socks, don't count; a quality sweater for someone into fashion does)
- matches one of their dislikes
- doesn't suit the relationship (for a coworker, keep it professional)
- doesn't fit what the user wants this time, when that's given (it comes first)
- doesn't suit their style, gender or age by its name: a cute, pastel or cartoon-animal design (like a "Little Bear" or kawaii desk mat, or keycaps or gear in a sweet or pastel colourway whose name says so, like "Patisserie", "Sakura", "Bubblegum", "Strawberry", "Milk Tea", "Pastel" or "Pink") for a man in his 20s, unless their interests or likes point that way. Judge the design words in the name, not just the product type
- only shares a word with the idea but is a different thing (a board game called "Steam Power" for a Steam gift card or PC gaming idea)
- is for the wrong team: if they're a fan of a specific team (like the Edmonton Oilers), team gear must be THAT team's by its name. Another team's gear, or a national team (like Hockey Canada), doesn't count
- isn't one specific product (for example a category page, a list of products, or a store page)
- isn't a real gift on its own (spare parts, refills, straps, cables or add-ons for gear they may not own)${
      lastMinute || experienceAsked ? " (here, a gift card, class or experience tied to their interests counts as a real gift)" : ""
    }
- has a title that isn't in English
- is made for a different gender than theirs (check "made for" and the name), or is a kids' product when they're an adult
- doesn't suit their age range
- is basically a duplicate of a better item in the list
- is a gift card or e-gift card that can't be used for the interest it's meant for. The card must work where they'd actually use it: Nintendo eShop for Nintendo Switch, Steam, Xbox or PlayStation cards for those platforms, a store's own card for that store. An Apple or iTunes card only fits someone into Apple devices or apps; it can't buy Nintendo Switch or PC games

Reply with JSON only, in this exact shape:
{ "reviews": [ { "id": 0, "score": 7, "keep": true, "note": "a few words", "why": "one short line" } ] }

"note": a few words on your decision (for the app's own log).
"why": only for products you keep, one short line (under ${MAX_WHY_WORDS} words) on why it suits ${person.name}. Talk about ${person.name} by name or as he, she or they, never as "you" or "your" (the user is buying it for them). It must name their actual interests or details from above, for example "Ties together her love of pottery and morning coffee." Never write lines that fit anyone, like "a great gift for anyone". If it matches their wish list, say so (for example "They mentioned wanting a lavender candle."). Only describe what the product name says. For products you don't keep, use "".`;

    const reviewSchema = s.obj({
      reviews: s.list(s.obj({ id: s.int(), score: s.int(), keep: s.bool(), note: s.str(), why: s.str() })),
    });
    const reviewed = await askGemini(reviewPrompt, reviewSchema);
    const reviews: Review[] = Array.isArray(reviewed.reviews) ? reviewed.reviews : [];

    // Every kept product gets a "Why this gift" note. If the review didn't write a usable one,
    // fall back to the interest the Profiler planned it for.
    const interestOf = new Map((plan.ideas ?? []).map((i) => [i.idea, i.interest]));
    const firstName = String(person.name ?? "").split(" ")[0] || "them";
    const fallbackWhy = (p: Product) => {
      const interest = p.idea ? interestOf.get(p.idea) : "";
      return interest ? `Picked for ${firstName}'s interest in ${interest}.` : "";
    };
    for (const r of reviews) {
      const id = Number(r.id);
      if (!items[id]) continue;
      items[id] = { ...items[id], why: cleanWhy(r.why) || fallbackWhy(items[id]) };
    }
    for (let i = 0; i < items.length; i++) if (!items[i].why) items[i] = { ...items[i], why: fallbackWhy(items[i]) };

    const indexOf = (p: Product) => items.findIndex((q) => q.url === p.url);
    const scores = new Map<number, number>();
    for (const r of reviews) {
      const id = Number(r.id);
      if (r.keep === true && Number(r.score) >= MIN_SCORE && items[id]) scores.set(id, Number(r.score));
    }

    // Conditional: if fewer than 3 products pass the review, skip the Curator
    if (scores.size < 3) {
      const removedExamples = reviews
        .filter((r) => !scores.has(r.id) && items[r.id] && r.note)
        .slice(0, 3)
        .map((r) => ({ title: items[r.id].title, note: String(r.note) }));
      return NextResponse.json({
        intro: "",
        picks: [],
        pair: null,
        sets: [],
        fallback: true,
        // Still only show products that passed the review, never the unchecked list
        approved: (products ?? []).filter((p) => scores.has(indexOf(p))).map((p) => items[indexOf(p)]),
        stats: { reviewed: items.length, passed: scores.size, removedExamples },
      });
    }

    const keptIds = [...scores.keys()].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0)).slice(0, 20);
    const keptList = keptIds
      .map(
        (id) =>
          `${id}. ${items[id].title} | ${items[id].store} | ${
            items[id].price !== null ? `$${items[id].price!.toFixed(2)}` : "price unknown"
          } | made for: ${items[id].audience ?? "not stated"} | idea: ${items[id].idea ?? "general"}${items[id].fast ? ` | fast: ${items[id].fast}` : ""}${items[id].seen ? " | seen before" : ""}`
      )
      .join("\n");

    // Agent 4: Gift Curator — picks the best, explains why, and builds themed gift sets
    const curatePrompt = `You are the Gift Curator agent for WrapWise, a Canadian gift-finding app.
Pick the best gifts for this person, explain why each fits them personally, and build themed gift sets.

${about}

Products that passed review:
${keptList}

Top picks rules:
- Pick the 4 or 5 best products by id from the list above, each from a different interest where you can (at least 3)
- If a product clearly matches their wish list, include it in the top picks
- Prefer small Canadian shops (store names without .ca or .com) over big retailers (store names ending in .ca or .com) when the fit is similar
- Top picks should feel worth the budget: prefer gifts that use a good part of it (unless the user asked for cheaper). Small add-ons belong in gift sets, not top picks
- Products marked "seen before" were shown in an earlier search. Prefer new products for the top 3; use at most 1 "seen before" product, and only when it's clearly a better fit than the new ones
- If "what the user wants this time" is given, all 3 picks must fit it first. The variety rule and the saved-gift limits bend to it (if they asked for keycaps, 3 different keycap sets is right)
- VARIETY: the 3 picks must be 3 DIFFERENT KINDS of gift (not three accessories, not three bags) from 3 DIFFERENT STORES where the list allows, and cover different interests
- For each, write one short, natural sentence (under ${MAX_WHY_WORDS} words) about why it fits ${person.name}, talking about them by name or as he, she or they (never "you" or "your"), naming their actual interests or details (for example: "Since Jane plays hockey, this team toque lets her rep her team at the rink."). Never use lines that fit anyone, like "a great gift for anyone"
- Be honest: only describe what the product actually is, based on its name. Never invent features (like a team logo) or a link to an interest that isn't real. If a product doesn't truly connect to an interest, don't pick it

Gift set rules:
- Build 2 or 3 gift sets (at least 1 whenever the products allow). Each set is 2 to 4 products from the list that work together for one clear purpose that fits this person (for example "Cozy night in", "Race day kit", "Morning coffee ritual", "Self-care evening"). Aim for 3 or 4 products when the budget allows
- Give the sets variety: each set should center on a different interest or pair of interests (not three PC gaming sets). Several items from the same interest in one set is good (a desk mat + wrist rest + keyboard cable), and so is 2 items from one interest with 2 from another when they share one moment
- A set is a full gift for the budget: together the products should come to about 60% to 100% of $${plan.budgetMax} (never over it)${cheapAsked ? " (they asked for cheaper, so smaller sets are fine)" : ""}. Pick bigger items for sets rather than several small add-ons
- Every product in a set must clearly belong to the theme, based on what its name says. If you can't make a set that truly makes sense, make fewer sets (an empty list is fine)
- The products in a set must be DIFFERENT KINDS of things that go together (a chalk bag + chalk + a brush), never two of the same kind (not two chalk bags, not two mugs)
- A set can use one interest (a desk upgrade: desk mat + wrist rest) or mix interests around one shared moment (a cozy night in: tea + a jigsaw puzzle). Every item must clearly fit the theme by its name: never put an unrelated item in a themed set (no climbing gear in a keyboard kit)
- Each set's total price must be $${plan.budgetMax} or less, and only use products with a known price
- Mix stores within a set where you can
- Don't use the same product in more than one set, and never use one of your top picks in a set
- Give each set a short theme name (2 to 4 words) and one sentence (under ${MAX_WHY_WORDS} words) about why it suits this person, naming their actual interests

Writing rules:
- Plain, friendly language. Don't use words like "perfect", "ultimate" or "must-have"
- Never mention what was left out or avoided
- Never mention the user's saved list, liked gifts or earlier searches (the notes may be shared with family)
- Write a one-sentence intro to the picks

Reply with JSON only, in this exact shape:
{
  "intro": "one sentence",
  "topPicks": [ { "id": 0, "reason": "one sentence" } ],
  "sets": [ { "theme": "Cozy night in", "ids": [0, 1], "reason": "one sentence" } ]
}`;

    const curateSchema = s.obj({
      intro: s.str(),
      topPicks: s.list(s.obj({ id: s.int(), reason: s.str() }), 5),
      sets: s.list(s.obj({ theme: s.str(), ids: s.list(s.int(), 4), reason: s.str() }), 3),
    });
    const curated = await askGemini(curatePrompt, curateSchema);

    const removedExamples = reviews
      .filter((r) => !scores.has(r.id) && items[r.id] && r.note)
      .slice(0, 3)
      .map((r) => ({ title: items[r.id].title, note: String(r.note) }));

    // Conditional: top picks must be 3 different kinds of gift from 3 different stores, and worth the
    // budget (not a $12 add-on for a $200 budget), unless the user asked for something specific.
    // The Curator's choices are checked; anything that breaks a rule is swapped for the best passed gift
    // that fits, relaxing the rules one at a time only when nothing else is left.
    const chosen: { id: number; reason: string }[] = [];
    const usedStores = new Set<string>();
    const usedIdeas = new Set<string>();
    const usedKinds = new Set<string>();
    // The kind of gift: the idea it was found for ("gaming mouse"), so two mice from different brands
    // count as the same kind; the name is only a backup when there's no idea
    const kindOf = (id: number) =>
      (items[id].idea ? `idea:${items[id].idea.toLowerCase()}` : null) ?? productType(items[id].title) ?? `item-${id}`;
    // Small Canadian shops first: at most 1 big-retailer top pick, unless it's last-minute
    const isBig = (id: number) => items[id].source === "tavily" || items[id].bigStore === true;
    const bigOK = (id: number) => lastMinute || !isBig(id) || chosen.filter((c) => isBig(c.id)).length < 1;
    const priceFloor = cheapAsked || specificAsk ? 0 : plan.budgetMax * 0.25;
    const worthIt = (id: number) => items[id].price === null || items[id].price! >= priceFloor;
    // Hard minimum for a top pick (15% of the budget): cheap add-ons like $10 straps go to "More ideas"
    // and gift sets instead. Fewer top picks is better than a filler one.
    const hardFloor = cheapAsked || specificAsk ? 0 : plan.budgetMax * 0.15;
    const aboveFloor = (id: number) => items[id].price === null || items[id].price! >= hardFloor;
    // Spread the picks across their interests (not two tea gifts when they also love plants and puzzles)
    const pickInterest = (id: number) =>
      (interestOf.get(items[id].idea ?? "") ?? items[id].idea ?? "").toLowerCase();
    const newInterest = (id: number) => specificAsk || !chosen.some((c) => pickInterest(c.id) === pickInterest(id));
    // The kind of shop a pick comes from (tech, sports, outdoor...). Different interests like "PC gaming"
    // and "desk setup" can still all be keyboard-shop items, so top picks spread across shop types first.
    const storeArea = new Map(SHOPIFY_STORES.map((st) => [st.name, st.category] as [string, string]));
    // Big-store items (Canada Computers) use their idea's shop category
    const ideaArea = new Map((plan.ideas ?? []).map((i) => [i.idea, (i.storeCategories ?? [])[0]]));
    const areaOf = (id: number) =>
      storeArea.get(items[id].store) ?? ideaArea.get(items[id].idea ?? "") ?? `idea:${pickInterest(id)}`;
    const newArea = (id: number) => specificAsk || !chosen.some((c) => areaOf(c.id) === areaOf(id));
    const take = (id: number, reason: string) => {
      chosen.push({ id, reason });
      usedStores.add(items[id].store);
      usedIdeas.add(items[id].idea ?? "");
      usedKinds.add(kindOf(id));
    };
    const fresh = (id: number) => !chosen.some((c) => c.id === id);
    const newKind = (id: number) => specificAsk || !usedKinds.has(kindOf(id));
    const levels: ((id: number) => boolean)[] = [
      (id) => bigOK(id) && !usedStores.has(items[id].store) && newKind(id) && worthIt(id) && newInterest(id) && newArea(id),
      (id) => bigOK(id) && !usedStores.has(items[id].store) && newKind(id) && aboveFloor(id) && newInterest(id) && newArea(id),
      (id) => bigOK(id) && !usedStores.has(items[id].store) && newKind(id) && worthIt(id) && newInterest(id),
      (id) => bigOK(id) && !usedStores.has(items[id].store) && newKind(id) && worthIt(id) && !usedIdeas.has(items[id].idea ?? ""),
      (id) => bigOK(id) && !usedStores.has(items[id].store) && newKind(id) && worthIt(id),
      (id) => newKind(id) && worthIt(id),
      (id) => !usedStores.has(items[id].store) && newKind(id) && aboveFloor(id),
      (id) => newKind(id) && aboveFloor(id),
      // Never two of the same kind (better 2 great picks than repeats), unless they asked for one thing
    ];
    // The Curator's picks go first, but only ones that add a new interest and kind of shop;
    // then the best-scored items fill in, relaxing one rule at a time
    for (const t of Array.isArray(curated.topPicks) ? curated.topPicks : []) {
      const id = Number(t.id);
      if (chosen.length >= (scores.size >= 10 ? MAX_PICKS : 3) || !scores.has(id) || !fresh(id)) continue;
      // A specific request is already checked by the review, so the Curator's choice stands
      if (!specificAsk && !levels[0](id)) continue;
      take(id, String(t.reason ?? ""));
    }
    const byScore = [...scores.keys()].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
    for (const ok of levels) {
      for (const id of byScore) {
        if (chosen.length >= 3) break;
        if (fresh(id) && ok(id)) take(id, "");
      }
    }
    // Picks 4 and 5: only strong ones (a new interest, a new store, worth the budget), and only when
    // there are plenty of gifts, so gift sets and More ideas still have enough to work with
    const extraTarget = byScore.length >= 10 ? MAX_PICKS : 3;
    for (const ok of levels.slice(0, 3)) {
      for (const id of byScore) {
        if (chosen.length >= extraTarget) break;
        if (fresh(id) && ok(id)) take(id, "");
      }
    }
    // Always at least 3 top picks when there are enough different gifts, even if cheaper
    for (const id of byScore) {
      if (chosen.length >= 3) break;
      if (fresh(id) && newKind(id)) take(id, "");
    }
    // Still under 3 (every gift came from 1-2 ideas): a different store's version, if it's not the
    // same product type as a pick already chosen from that store
    for (const id of byScore) {
      if (chosen.length >= 3) break;
      if (fresh(id) && !usedStores.has(items[id].store) && aboveFloor(id)) take(id, "");
    }
    const picks = chosen.map((t) => ({
      product: items[t.id],
      reason: cleanWhy(t.reason) || items[t.id].why || "",
    }));

    // Double-check every gift set: real products, known prices, within budget, no repeats
    // Gift sets never repeat the top picks (they're extra ideas, not the same gifts again)
    const usedInSets = new Set<number>(chosen.map((c) => c.id));
    type SetDraft = { theme: string; reason: string; ids: number[]; total: number; mixed: boolean };
    const drafts: SetDraft[] = [];
    for (const set of Array.isArray(curated.sets) ? curated.sets : []) {
      const ids: number[] = Array.isArray(set.ids) ? [...new Set<number>(set.ids)] : [];
      if (ids.length < 2 || ids.length > 4) continue;
      if (!ids.every((id) => scores.has(id) && items[id].price !== null && !usedInSets.has(id))) continue;
      // A set is different things that go together, never two of the same kind (two chalk bags)
      // Two items found for the same gift idea are the same kind (two mice), whatever their names say
      const kinds = ids.map((id) => productType(items[id].title) ?? `item-${id}`);
      const ideasIn = ids.map((id) => items[id].idea).filter(Boolean);
      if (new Set(kinds).size < kinds.length || new Set(ideasIn).size < ideasIn.length) continue;
      const total = ids.reduce((sum, id) => sum + (items[id].price ?? 0), 0);
      if (total > plan.budgetMax) continue;
      // A set has to be a real gift for the budget: at least 40% of it ($66 of $165), unless they
      // asked for cheaper. A $33 set on a $165 budget isn't using the budget.
      if (!cheapAsked && !specificAsk && total < plan.budgetMax * 0.4) continue;
      // No tiny filler in a set (a $6.88 stand next to a $60 mouse pad on a $175 budget)
      if (!cheapAsked && ids.some((id) => (items[id].price ?? 0) < plan.budgetMax * 0.1)) continue;
      // Mixed sets (items from different interests, like tea + a puzzle for "Cozy night in") are
      // allowed, but only after a separate check below confirms every item fits the theme
      const mixed = new Set(ids.map((id) => pickInterest(id)).filter(Boolean)).size > 1;
      drafts.push({ theme: String(set.theme ?? "Gift set"), reason: String(set.reason ?? ""), ids, total, mixed });
    }

    // Set check (only for mixed sets): a separate, strict look at whether each item clearly belongs
    // to the set's theme. A keyboard kit with a climbing chalk pot fails; tea + a puzzle for a cozy
    // night in passes. If the check can't run, mixed sets are left out to be safe.
    const mixedDrafts = drafts.filter((d) => d.mixed);
    const mixedOK = new Set<number>();
    if (mixedDrafts.length > 0) {
      try {
        const checkPrompt = `You check gift sets for WrapWise. A set passes only if EVERY item clearly belongs to the set's theme, judged by the item names, and the theme describes one moment or use that all the items share.
Fail a set if any item doesn't fit its theme (for example "Keyboard customization kit" with a climbing chalk pot fails; "Cozy night in" with loose leaf tea and a jigsaw puzzle passes; "Desk upgrade" with a desk mat and a wrist rest passes).

${mixedDrafts.map((d, i) => `${i}. ${d.theme}: ${d.ids.map((id) => items[id].title).join(" + ")}`).join("\n")}

Reply with JSON only: { "checks": [ { "set": 0, "pass": true } ] }`;
        const checked = await askGemini(
          checkPrompt,
          s.obj({ checks: s.list(s.obj({ set: s.int(), pass: s.bool() }), 3) })
        );
        for (const c of Array.isArray(checked.checks) ? checked.checks : []) {
          if (c?.pass === true && mixedDrafts[Number(c.set)]) mixedOK.add(Number(c.set));
        }
      } catch {
        // No check, no mixed sets
      }
    }

    const sets: { theme: string; reason: string; items: Product[]; total: number }[] = [];
    for (const d of drafts) {
      if (d.mixed && !mixedOK.has(mixedDrafts.indexOf(d))) continue;
      // Each product in only one set (a rejected set doesn't hold on to its items)
      if (d.ids.some((id) => usedInSets.has(id))) continue;
      d.ids.forEach((id) => usedInSets.add(id));
      sets.push({
        theme: d.theme,
        reason: cleanWhy(d.reason),
        items: d.ids.map((id) => items[id]),
        total: Math.round(d.total * 100) / 100,
      });
      if (sets.length >= 3) break;
    }

    // No set from the Curator: build one from leftover gifts for the same interest (different kinds,
    // like a mouse + keycaps for PC gaming), best-scored first, 30% to 100% of the budget
    // Up to 2 sets in all: a second automatic set from what's still left
    const buildSet = (reusePicks: boolean): boolean => {
      // Normally from gifts that aren't already shown in a top pick or a set; as a last resort
      // (no set at all), top picks may be reused so a small search still gets a set
      const inASet = new Set(sets.flatMap((x) => x.items.map((it) => items.indexOf(it))));
      const left = byScore.filter(
        (id) => items[id].price !== null && !inASet.has(id) && (reusePicks || !usedInSets.has(id))
      );
      // Group by interest first; then by kind of shop, so related interests can share a set
      // (keycaps for "mechanical keyboards" + a mouse for "PC gaming" from tech shops)
      const byInterest = new Map<string, number[]>();
      for (const id of left) byInterest.set(pickInterest(id), [...(byInterest.get(pickInterest(id)) ?? []), id]);
      for (const id of left) byInterest.set(`area:${areaOf(id)}`, [...(byInterest.get(`area:${areaOf(id)}`) ?? []), id]);
      // Try every pair and trio (the lists are short) and keep the fullest one that fits the budget
      const kindOfSet = (id: number) => items[id].idea ?? productType(items[id].title) ?? `item-${id}`;
      let best: { interest: string; ids: number[]; total: number } | null = null;
      for (const [interest, all] of byInterest) {
        // Only real interests or real kinds of shop (items with no known idea never get grouped together)
        if (!interest || interest.startsWith("area:idea:")) continue;
        const ids = all.filter((id) => (items[id].price ?? 0) >= plan.budgetMax * 0.1).slice(0, 12);
        const combos: number[][] = [];
        for (let a = 0; a < ids.length; a++)
          for (let b = a + 1; b < ids.length; b++) {
            combos.push([ids[a], ids[b]]);
            for (let c = b + 1; c < ids.length; c++) combos.push([ids[a], ids[b], ids[c]]);
          }
        for (const combo of combos) {
          if (new Set(combo.map(kindOfSet)).size < combo.length) continue; // never two mice
          const total = combo.reduce((t, id) => t + (items[id].price ?? 0), 0);
          if (total > plan.budgetMax || total < plan.budgetMax * 0.45) continue;
          const better = !best || combo.length > best.ids.length || (combo.length === best.ids.length && total > best.total);
          if (better)
            best = { interest, ids: combo, total };
        }
      }
      if (!best) return false;
      {
        best.ids.forEach((id) => usedInSets.add(id));
        const AREA_SETS: Record<string, string> = { tech: "Desk Setup", sports: "Game Day", outdoor: "Adventure", food: "Treat", home: "Cozy Home", beauty: "Self-Care", grooming: "Grooming", games: "Game Night", books: "Reading", plants: "Plant Lover", art: "Creative", pets: "Pet Lover", fashion: "Style" };
        const isArea = best.interest.startsWith("area:");
        const label = isArea
          ? AREA_SETS[best.interest.slice(5)] ?? "Gift"
          : best.interest.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bPc\b/g, "PC");
        const about = [...new Set(best.ids.map((id) => pickInterest(id)).filter(Boolean))].join(" and ").replace(/\bpc\b/g, "PC");
        // A second set with the same name gets named after its interests instead
        const cap = (t: string) => t.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bPc\b/g, "PC").replace(/\bAnd\b/g, "&");
        let theme = `${label} Set`;
        if (sets.some((x) => x.theme === theme) && about) theme = `${cap(about)} Set`;
        if (sets.some((x) => x.theme === theme)) theme = `More ${label} Gifts`;
        sets.push({
          theme,
          reason: `A few ${about || "favourite"} gifts that go together for ${person.name}.`,
          items: best.ids.map((id) => items[id]),
          total: Math.round(best.total * 100) / 100,
        });
      }
      return true;
    };
    for (let round = 0; round < 2 && sets.length < 2 && !cheapAsked; round++) if (!buildSet(false)) break;
    // Still under 2 sets: top picks may be reused (never an item already in a set)
    for (let round = 0; round < 2 && sets.length < 2 && !cheapAsked; round++) if (!buildSet(true)) break;

    // Only keep the "more ideas" that passed review (with their "Why this gift" notes)
    // Cheaper extras that passed review count too (a $25 puzzle or tea sampler is still a good idea),
    // best-scored first
    // At most 2 per gift idea (not 6 chocolate bars) and 12 in all
    const perIdeaMore: Record<string, number> = {};
    const approved = [...new Set([...(products ?? []), ...(extras ?? [])].map((p) => indexOf(p)))]
      .filter((id) => scores.has(id))
      .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
      .filter((id) => {
        if (chosen.some((c) => c.id === id) || usedInSets.has(id)) return true; // shown above anyway
        const k = items[id].idea ?? kindOf(id);
        perIdeaMore[k] = (perIdeaMore[k] ?? 0) + 1;
        return perIdeaMore[k] <= 2;
      })
      .slice(0, 20)
      .map((id) => items[id]);

    return NextResponse.json({
      intro: curated.intro ?? "",
      picks,
      pair: null,
      sets,
      approved,
      fallback: picks.length === 0,
      stats: { reviewed: items.length, passed: scores.size, removedExamples },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Curator failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
