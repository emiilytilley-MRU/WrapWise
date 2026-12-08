import { productType } from "@/lib/feedback";
import { DIRECTION_RULES, isSpecificRequest, wantsExperiences } from "@/lib/directions";
import { NextResponse } from "next/server";
import { askGemini, s } from "@/lib/gemini";
import { CATEGORY_KEYS, SHOPIFY_STORES, TAVILY_RETAILERS } from "@/lib/stores";

// What each category's small shops actually sell (so "books" isn't read as novels)
const CATEGORY_SELLS: Record<string, string> = {
  beauty: "skincare, makeup, bath and body, essential oils",
  fashion: "clothing, shoes, bags, outerwear",
  books: "stationery, fountain pens, notebooks, journals, art prints (novels and books only from big retailers)",
  sports: "boxing gear, home fitness equipment, yoga and activewear, hockey training gear, NHL team apparel and fan gear",
  tech: "phone cases, mechanical keyboards, keycaps, desk mats, keyboard and desk accessories",
  grooming: "beard care, shaving, skincare for men",
  home: "candles, furniture and decor, kitchen tools and cookware, beeswax wraps, bedding",
  food: "coffee, tea, chocolate, spices, sauces and preserves",
  jewellery: "jewellery",
  games: "board games, jigsaw puzzles, toys",
  plants: "houseplants, planters, plant care",
  art: "art supplies (paint, sketchbooks, markers)",
  outdoor: "camping, hiking gear, hammocks",
  baby: "baby clothes and gear",
  pets: "pet clothing, toys and accessories",
};

// What each store category actually has, so ideas are things our shops really sell
const SHOP_MENU = CATEGORY_KEYS.map(
  (c) =>
    `${c} [${CATEGORY_SELLS[c] ?? c}]: ${SHOPIFY_STORES.filter((s) => s.category === c).map((s) => s.name).join(", ")}` +
    `${TAVILY_RETAILERS[c]?.length ? ` (big retailers, backup only: ${TAVILY_RETAILERS[c].slice(0, 2).join(", ")})` : ""}`
).join("\n");
import { detailHint, relationshipLabel } from "@/lib/occasions";

type Idea = {
  interest: string;
  idea: string;
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  mustInclude: string[];
  isDigital: boolean;
};


function interestCount(interests: unknown): number {
  if (Array.isArray(interests)) return interests.length;
  return String(interests ?? "").split(",").map((x) => x.trim()).filter(Boolean).length;
}

// Safety net for variety: when someone has 3+ interests and didn't ask for one specific thing,
// no interest gets more than 2 ideas and no search word is shared by more than 2 ideas.
// This stops one "More like this" (or one strong interest) from taking over every result.
function keepVariety(request: string, interests: number) {
  const free = !isSpecificRequest(request);
  const perInterest = new Map<string, number>();
  const perTerm = new Map<string, number>();
  const perKind = new Map<string, number>();
  return (i: Idea) => {
    if (!free || interests < 3) return true;
    const key = i.interest.toLowerCase().trim();
    const terms = [...new Set(i.searchTerms.map((t) => t.toLowerCase().trim().replace(/s$/, "")))];
    if ((perInterest.get(key) ?? 0) >= 2) return false;
    if (terms.some((t) => (perTerm.get(t) ?? 0) >= 2)) return false;
    // Same kind of product ("keycap set", "artisan keycaps"): at most 2 ideas
    const kind = productType(i.idea);
    if (kind && (perKind.get(kind) ?? 0) >= 2) return false;
    if (kind) perKind.set(kind, (perKind.get(kind) ?? 0) + 1);
    perInterest.set(key, (perInterest.get(key) ?? 0) + 1);
    for (const t of terms) perTerm.set(t, (perTerm.get(t) ?? 0) + 1);
    return true;
  };
}

// At most 2 ideas may be the same kind of product as a saved or liked gift ("gaming mouse pad" when a
// mouse pad is saved), so a long saved list never takes over the search. Skipped for specific requests.
function limitTasteIdeas(taste: string[], request: string) {
  const kinds = new Set(taste.map((t) => productType(t.split(" (idea:")[0])).filter(Boolean) as string[]);
  let used = 0;
  return (i: Idea) => {
    if (isSpecificRequest(request)) return true;
    const kind = productType(i.idea);
    if (!kind || !kinds.has(kind)) return true;
    used++;
    return used <= 2;
  };
}

function coverInterests(list: Idea[], max: number): Idea[] {
  // 1st: a new interest from a new kind of shop (so "PC gaming", "keyboards" and "desk setup" don't
  // fill every slot from the same tech shops); 2nd: any new interest; then the rest in the AI's order
  const picked: Idea[] = [];
  const interests = new Set<string>();
  const areas = new Set<string>();
  const add = (i: Idea) => {
    picked.push(i);
    interests.add(i.interest.toLowerCase().trim());
    areas.add(i.storeCategories[0] ?? "");
  };
  for (const i of list) {
    if (picked.length >= max) break;
    if (!interests.has(i.interest.toLowerCase().trim()) && !areas.has(i.storeCategories[0] ?? "")) add(i);
  }
  for (const i of list) {
    if (picked.length >= max) break;
    if (!picked.includes(i) && !interests.has(i.interest.toLowerCase().trim())) add(i);
  }
  for (const i of list) {
    if (picked.length >= max) break;
    if (!picked.includes(i)) add(i);
  }
  // Keep the AI's order within the chosen ideas
  const chosen = new Set(picked);
  return list.filter((i) => chosen.has(i));
}

// Fancy words make shop searches miss ("luxurious botanical bubble bath formula" finds nothing; "bubble
// bath" finds plenty). Strip them from the idea and its search phrases, and always include the plain
// product type (the idea's last two words) as a search phrase.
const FANCY = /\b(luxurious|luxury|artisan(al)?|premium|gourmet|deluxe|high[- ]end|single[- ]origin|handcrafted|hand[- ]crafted|elegant|exquisite|curated|botanical|formula|collection|tasting)\b/gi;
function plainIdea(i: Idea): Idea {
  const clean = (t: string) => t.replace(FANCY, " ").replace(/\s+/g, " ").trim();
  const idea = clean(i.idea) || i.idea;
  const words = idea.toLowerCase().split(/[^a-z0-9'-]+/).filter(Boolean);
  const tail = words.slice(-2).join(" ");
  // (not the last word alone: "stand" matched toilet paper stands and jewellery stands)
  const terms = [...new Set([...i.searchTerms.map(clean).filter(Boolean), tail])]
    .filter((t) => t.length > 2)
    .slice(0, 5);
  return { ...i, idea, searchTerms: terms };
}

// "NHL team hoodie" for an Edmonton Oilers fan finds Jets and Canucks hoodies. Put the team's name in
// the idea and its searches, and require it in the product name.
function namedTeam(i: Idea): Idea {
  const generic = /\b(?:nhl|nba|nfl|mlb|cfl|mls|hockey|sports)?\s*team\b/i;
  if (!generic.test(i.idea) || !i.interest.trim()) return i;
  const team = i.interest.trim().split(/\s+/).pop()!.replace(/[^a-z0-9]/gi, "");
  if (team.length < 3) return i;
  // Already names the team ("Oilers team hoodie"): just make the team the only required word
  if (new RegExp(`\\b${team}\\b`, "i").test(i.idea)) return { ...i, mustInclude: [team.toLowerCase()] };
  const swap = (t: string) => t.replace(generic, team).replace(/\s+/g, " ").trim();
  // "Oilers team hoodie": the team stays a required word (the last two words count as the product type)
  return {
    ...i,
    idea: i.idea.replace(generic, `${team} team`).replace(/\s+/g, " ").trim(),
    searchTerms: [...new Set(i.searchTerms.map(swap))],
    // Only the team's name counts: "hockey" or "nhl" would let in Hockey Canada and other teams' gear
    mustInclude: [team.toLowerCase()],
  };
}

// True when an idea is basically the name of a product the user already saw or saved
function copiesKnownProduct(idea: string, titles: string[]): boolean {
  const words = (t: string) =>
    new Set(t.toLowerCase().split(" (idea:")[0].split(/[^a-z0-9]+/).filter((w) => w.length > 2));
  const a = words(idea);
  if (a.size < 4) return false; // short plain ideas like "coiled keyboard cable" are fine
  return titles.some((t) => {
    const b = words(t);
    let shared = 0;
    for (const w of a) if (b.has(w)) shared++;
    return shared / a.size >= 0.75;
  });
}

export async function POST(req: Request) {
  try {
    const person = await req.json();
    const budgetMax = person.budget ?? 50;
    const request: string = (person.request ?? "").trim();
    const avoid: string[] = Array.isArray(person.avoid) ? person.avoid.slice(0, 15) : [];
    const received: string[] = Array.isArray(person.received) ? person.received.slice(0, 20) : [];
    // Conditional: the wish list (things they've said they want) comes first
    const wishes: string[] = (Array.isArray(person.wishes) ? person.wishes : [])
      .map((w: { text?: string }) => String(w?.text ?? "").trim())
      .filter(Boolean)
      .slice(0, 10);
    type Fb = { title: string; reason: string; kind?: string; idea?: string };
    const allFeedback = (Array.isArray(person.feedback) ? person.feedback : []) as Fb[];
    const feedback = allFeedback.filter((f) => f.kind !== "like");
    const liked = allFeedback.filter((f) => f.kind === "like");
    // Saved and liked gifts, sent by the person page (older pages only send feedback)
    const taste: string[] = Array.isArray(person.taste)
      ? person.taste.map(String).slice(0, 15)
      : liked.slice(-10).map((f) => (f.idea ? `${f.title} (idea: ${f.idea})` : f.title));

    // Conditional: time left until the need-by date changes the kind of gifts to plan
    const timing = person.timing as { daysLeft: number; urgency: string; needBy: string } | null;
    // Conditional: last-minute mode is on automatically when time is short, or when the user turns it on
    const lastMinute =
      typeof person.lastMinute === "boolean"
        ? person.lastMinute
        : Boolean(timing && (timing.urgency === "rush" || timing.urgency === "late"));
    let timeRule = "";
    if (lastMinute) {
      const when = timing
        ? `the user needs this gift by ${timing.needBy}, only ${Math.max(0, timing.daysLeft)} days away`
        : "the user needs this gift very soon";
      timeRule = `Time (last-minute mode): ${when}. Plan gifts that are easy to get quickly in Canada, like things big retailers keep in stock for in-store pickup or fast shipping (Canadian Tire, Indigo, Best Buy, SportChek, Shoppers Drug Mart). Don't suggest personalized, custom-made or made-to-order gifts.
Also include 1 or 2 ideas that can be given instantly and still fit their interests: an e-gift card to a store tied to an interest (for example "Indigo e-gift card" for a reader, "SportChek gift card" for a runner, "Nintendo eShop gift card" for Switch games, "Steam gift card" for PC games; never a card that can't be used for that interest, like an Apple card for Switch or PC games), an online class, or an experience like a class, tasting or tickets. Set isDigital to true for those ideas only.`;
    } else if (timing && (timing.urgency === "soon" || timing.urgency === "rush" || timing.urgency === "late")) {
      timeRule = `Time: the user needs this gift by ${timing.needBy}, about ${Math.max(0, timing.daysLeft)} days away. Avoid personalized, custom-made or made-to-order gifts.`;
    }

    // Conditional: the relationship sets the gift direction
    let rules = "";
    if (person.relationship === "Partner") {
      rules = "They're the user's partner, so personal, thoughtful or romantic gifts fit well.";
    } else if (person.relationship === "Coworker") {
      rules = "They're the user's coworker, so keep it professional. Think desk, coffee, treats or workday upgrades. Don't suggest clothing, beauty or personal care items.";
    } else if (person.relationship === "Family") {
      rules = "They're family, so warm, practical or sentimental gifts fit well.";
    } else {
      rules = "They're a friend, so fun, casual gifts that match their interests fit well.";
    }

    // Conditional: the specific relationship (Mom, Manager...) fine-tunes the direction
    const hint = detailHint(person.relationship_detail);
    if (hint) rules = `${rules} ${hint}`;

    // Conditional: gender decides which products are even possible (never women's items for a man)
    let genderRule = "";
    if (person.gender === "Man") {
      genderRule = `- He is a man. Every idea must be something made for or clearly suited to men. Never suggest women's clothing, dresses, purses, makeup, nail care, women's jewellery or "for her" gifts. For clothing, shoes, jewellery, fragrance or grooming, start the idea with "men's" (for example "men's merino toque")`;
    } else if (person.gender === "Woman") {
      genderRule = `- She is a woman. Every idea must be something made for or clearly suited to women. Never suggest men's clothing, beard care or "for him" gifts. For clothing, shoes, jewellery, fragrance or grooming, start the idea with "women's" (for example "women's merino toque")`;
    } else if (person.gender === "Non-binary") {
      genderRule = `- They are non-binary. Choose gender-neutral ideas, and for clothing or accessories say "unisex" in the idea`;
    } else {
      genderRule = `- Their gender isn't given, so prefer gender-neutral ideas, and avoid clothing that comes in men's and women's versions`;
    }

    const prompt = `You are the Profiler agent for WrapWise, a Canadian gift-finding app.
Plan specific gift ideas for this person.

Name: ${person.name}
Relationship: ${relationshipLabel(person.relationship, person.relationship_detail)}
Age range: ${person.age_range ?? "not given"}
Gender: ${person.gender ?? "not given"}
Occasion: ${person.occasion}
Budget: up to $${budgetMax} CAD
Interests: ${person.interests ?? "not given"}${
      wishes.length ? `\nWish list (things they said they want or need, TOP PRIORITY): ${wishes.join("; ")}` : ""
    }
Dislikes: ${person.dislikes ?? "none"}
Direction: ${rules}
${timeRule}
${request ? `What the user wants this time: ${request}${DIRECTION_RULES[request] ? `\n${DIRECTION_RULES[request]}` : ""}` : ""}
${avoid.length ? `Products already shown in earlier searches: ${avoid.join("; ")}. Never copy these product names as ideas. Bring in fresh directions, but never drop a strong interest just because it came up before.` : ""}
${received.length ? `Gifts they have ALREADY RECEIVED from the user (any occasion, any year): ${received.join("; ")}. Don't plan the same kind of gift again (if they got a mug, no mugs at all). Go for different kinds of gifts, even for the same interest.` : ""}
${feedback.length ? `Gifts the user said were NOT right for them, and why (learn from these): ${feedback.slice(-10).map((f) => `${f.title} (${f.reason})`).join("; ")}` : ""}
${taste.length ? `Gifts the user already saved or marked "More like this" for them (they show their taste, and they are ALREADY on the user's list): ${taste.join("; ")}. Never plan these exact products or copy their names. Use them as a hint for AT MOST 2 ideas, written in plain words: (a) the same kind of product in a different style, theme or brand (saved GMK keycaps → "artisan keycap set"), or (b) a related kind of product for the same interest (saved keycaps → "desk mat" or "wrist rest"). At most 1 idea may be type (a). The other ideas must cover their other interests as usual, and this never overrides the variety rule below.` : ""}

Gift idea rules:
${
  wishes.length
    ? `- Start with the wish list: 1 idea for each wish (up to 3 wishes), within the budget. If a wish names a specific product or brand (like "Saje lavender candle"), the idea is that product, with the brand in the idea text: put its product words in searchTerms and its most distinctive product word (like "lavender"), not the brand name, in mustInclude. If a wish is general (like "needs athletic wear"), plan one specific product that meets it and suits their interests. For wish ideas, set "interest" to the wish's exact wording
`
    : ""
}- If "what the user wants this time" is given, it comes FIRST and wins over every other rule here: every idea must fit it (for example "something for his car" means car gifts, "no makeup" means no makeup ideas, "cheaper options" means ideas well under the budget). Their interests still guide the details, and saved or liked gifts never override it
- BUDGET: plan ideas that make good use of the budget (most ideas should typically cost about 40% to 100% of it), unless they asked for cheaper. With a big budget, plan bigger gifts (quality gear, a full kit, a set), not small accessories. Small add-ons are fine only as 1 or 2 of the 10 ideas
- PLAIN WORDS: write each idea as the plain product type in 2 to 4 words, the way shops name products ("bubble bath", "loose leaf tea sampler", "dark chocolate bar set", "plant pot", "watering can", "jigsaw puzzle"). Never add words like luxurious, luxury, artisan, artisanal, premium, gourmet, deluxe, high-end, single origin, handcrafted or elegant: a better gift comes from picking a better product, not from fancier words
- Give exactly 10 ideas, spread across their interests: at least 1 for EVERY interest listed, then 1 more for the strongest ones
- Write each idea as a kind of product in plain words ("coiled keyboard cable", "Oilers bottle opener"), never a store's full product name with brand, model or colour
- VARIETY: unless "what the user wants this time" names one specific product or interest (asking for "more like the gifts I liked" does NOT count), every idea must be a DIFFERENT KIND of gift. Never two of the same product type (not two wallets, not two bags, not two candles). Aim for a mix like: something to wear or carry, something for a hobby, something for their home or desk, and a treat or experience, each tied to an interest. When their interests include fashion, style or clothing, include at least one clothing idea (sweater, hoodie, scarf, jacket), and when they include accessories, at most two accessory ideas
- Use different storeCategories across the ideas where it makes sense, so the gifts come from different kinds of shops
- Every idea must come from an interest or wish listed above (or from what the user wants this time). Don't invent new interests, and use the interest's exact wording in "interest"
- If they have only one or two interests, give 3 different kinds of gifts for each one rather than drifting to unrelated gifts
- Each idea is a specific, giftable product someone would be excited to unwrap, clearly tied to the interest. Good: "NHL team toque", "running belt for phone and keys", "pour-over coffee kit". Bad: "headband", "water bottle", "hockey puck", "socks"
- Make every idea suit their age range (an adult never gets kids' products)
${genderRule}
- Skip any interest that doesn't fit the direction (for a coworker, skip beauty and clothing)
- searchTerms: 2 to 4 short phrases stores use in product names, each naming the product type in 1 to 3 words (for example "toque", "beanie", "running belt", "coffee grinder", "desk mat", "deskmat"). Keep multi-word product names together ("desk mat", never "desk" and "mat" separately). Don't put gender words like "men" or "women" in searchTerms. No brand names, no adjectives like "luxury", "extended" or "classic"
- storeCategories: 1 or 2 ONLY from this list: ${CATEGORY_KEYS.join(", ")}

Our shops (small Canadian shops first; big retailers only fill gaps):
${SHOP_MENU}
- SHOPS: plan ideas these small Canadian shops are known to sell, so real products are found (for example keyboard gear from Deskhero or Mech.land, outdoor gear from Taiga Works or VPO, hockey training gear from HockeyShot, NHL team hoodies, jerseys and hats from Pro Hockey Life, coffee from Phil & Sebastian, puzzles from Cobble Hill). At least 7 of the 10 ideas should fit one of these shops. Only plan something that needs a big retailer (like a specific team's jersey or a book) when it clearly matters to them
- isElectronics: true only if the idea is a tech gadget or tech accessory
- isDigital: true only for instant gifts (e-gift card, online class, experience, tickets) in last-minute mode or when they asked for experiences; otherwise false
- mustInclude: words where at least one MUST appear in a product's name for it to truly belong to this interest. For themed ideas, list the theme words (hockey idea: ["hockey", "nhl", "puck", "rink"]). Use [] only when the product type itself already matches the interest (coffee grinder for coffee, running belt for jogging)

Writing rules for the summary:
- One or two friendly, natural sentences, written to the user (say "your coworker", "your friend")
- Explain the direction based on who they are and the occasion, for example: "Since John is your coworker, a polished coffee or desk gift is a great fit for Christmas."
- Never mention what was left out, excluded or avoided

Reply with JSON only, in this exact shape:
{
  "summary": "the summary",
  "ideas": [
    { "interest": "hockey", "idea": "NHL team toque", "searchTerms": ["toque", "beanie"], "storeCategories": ["sports", "fashion"], "isElectronics": false, "mustInclude": ["hockey", "nhl"], "isDigital": false }
  ]
}`;

    // The exact answer shape: store categories can only come from our real list
    const schema = s.obj({
      summary: s.str(),
      ideas: s.list(
        s.obj({
          interest: s.str(),
          idea: s.str(),
          searchTerms: s.list(s.str(), 4),
          storeCategories: s.list(s.oneOf(CATEGORY_KEYS), 2),
          isElectronics: s.bool(),
          mustInclude: s.list(s.str()),
          isDigital: s.bool(),
        }),
        8
      ),
    });
    const result = await askGemini(prompt, schema);
    const validCategories = CATEGORY_KEYS as readonly string[];

    const planned: Idea[] = (Array.isArray(result.ideas) ? result.ideas : [])
      .map((i: Partial<Idea>) => ({
        interest: String(i.interest ?? ""),
        idea: String(i.idea ?? ""),
        searchTerms: Array.isArray(i.searchTerms) ? i.searchTerms.map(String) : [],
        storeCategories: (Array.isArray(i.storeCategories) ? i.storeCategories : []).filter((c) =>
          validCategories.includes(c)
        ),
        isElectronics: Boolean(i.isElectronics),
        mustInclude: Array.isArray(i.mustInclude) ? i.mustInclude.map((w) => String(w).toLowerCase()) : [],
        isDigital: (lastMinute || wantsExperiences(request)) && Boolean(i.isDigital),
      }))
      .map(plainIdea)
      .map(namedTeam)
      // Generic words never count as a theme ("hockey", "nhl" in an Oilers idea let in other teams)
      .map((i: Idea) => {
        const generic = /^(nhl|nba|nfl|mlb|cfl|mls|hockey|sports|team|jersey|hoodie)$/i;
        const themed = (i.mustInclude ?? []).filter((w) => !generic.test(w));
        return themed.length > 0 && themed.length < (i.mustInclude ?? []).length ? { ...i, mustInclude: themed } : i;
      })
      .filter((i: Idea) => i.idea && i.searchTerms.length > 0)
      .filter(keepVariety(request, interestCount(person.interests)))
      // Never plan a product that was already shown or saved (copied names find only that same item)
      .filter((i: Idea) => !copiesKnownProduct(i.idea, [...avoid, ...taste]))
      // Saved and liked gifts guide at most 2 ideas (the AI doesn't always keep to this on its own)
      .filter(limitTasteIdeas(taste, request));
    // Keep 6, covering every interest first (one idea each), then the rest in the AI's order,
    // so an interest listed last (like "jigsaw puzzles") never gets cut
    const ideas: Idea[] = coverInterests(planned, 9);

    return NextResponse.json({
      summary: result.summary ?? "",
      ideas,
      categories: ideas.map((i) => i.idea),
      searchTerms: [...new Set(ideas.flatMap((i) => i.searchTerms))],
      storeCategories: [...new Set(ideas.flatMap((i) => i.storeCategories))],
      isElectronics: ideas.some((i) => i.isElectronics),
      budgetMax,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Profiler failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
