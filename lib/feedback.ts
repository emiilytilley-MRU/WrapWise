// Turns "Not for them" feedback into firm rules for future searches,
// instead of only hoping the AI remembers the hint.

type FeedbackLike = {
  kind?: string;
  url: string;
  title: string;
  reason: string;
  store?: string;
  price?: number | null;
  occasion?: string;
};

type ProductLike = { title: string; url: string; store: string; price: number | null; audience?: string };

// Words that describe the packaging, not what the product is
const NOT_THE_TYPE = new Set([
  "set", "sets", "pack", "kit", "edition", "gift", "gifts", "bundle", "collection", "box", "trio", "duo",
  "pair", "tin", "the", "and", "with", "for", "new", "black", "white", "navy", "grey", "gray", "blue",
  "red", "green", "pink", "brown", "cream", "small", "medium", "large", "xl", "xs", "one", "size",
]);

// The kind of product, taken from its name: "The Ruby Crew Sweater - Navy" -> "sweater"
export function productType(title: string): string | null {
  const main = title.toLowerCase().split(/\s[-–|/]\s|,|\(/)[0];
  const words = main.split(/[^a-zà-ÿ]+/).filter((w) => w.length > 2 && !NOT_THE_TYPE.has(w));
  const last = words[words.length - 1];
  if (!last) return null;
  // "mugs" and "mug" are the same type
  return last.endsWith("ies") ? `${last.slice(0, -3)}y` : last.endsWith("ss") ? last : last.replace(/e?s$/, "");
}

// Who the person is, in the same words as a product's "audience" label
function labelFor(gender: string | null | undefined): string | null {
  if (gender === "Man") return "men";
  if (gender === "Woman") return "women";
  if (gender === "Non-binary") return "unisex";
  return null;
}

// Returns a check that says why a product should be skipped (or null to keep it)
// How many recent "Less like this" answers turn into firm rules. Older ones still hide that exact
// product, but stop ruling out whole kinds of gifts, so rules never pile up and shrink results forever.
const RULE_MEMORY = 20;

export function feedbackRules(
  allFeedback: FeedbackLike[],
  gender?: string | null,
  occasion?: string | null,
  budget?: number | null
) {
  // Only "Less like this" feedback makes rules; "More like this" is a hint for the AI
  const feedback = allFeedback.filter((f) => f.kind !== "like");
  const recent = feedback.slice(-RULE_MEMORY);
  const blockedTypes = new Set<string>(); // "Already has it", "Too generic"
  const blockedStoreTypes = new Set<string>(); // "Not their style": that store's version of that type
  const genderCheckTypes = new Set<string>(); // "Wrong gender": only allow if clearly made for them
  let priceCap = Infinity; // "Too expensive"

  for (const f of recent) {
    const type = productType(f.title);
    switch (f.reason) {
      // "Wrong interest" stays a hint for the AI: one hockey mug being wrong doesn't rule out all mugs
      case "Already has it":
      case "Too generic":
        if (type) blockedTypes.add(type);
        break;
      case "Not their style":
        if (type) blockedStoreTypes.add(`${(f.store ?? "").toLowerCase()}|${type}`);
        break;
      case "Wrong gender":
        if (type) genderCheckTypes.add(type);
        break;
      case "Too expensive":
        // Budgets differ between occasions, so only cap prices for the same occasion
        if (f.occasion && occasion && f.occasion !== occasion) break;
        // The most recent answer sets the cap (it doesn't keep dropping with every answer), and it never
        // goes below half the budget, so "too expensive" can't squeeze out every real gift
        if (typeof f.price === "number" && f.price > 0) {
          priceCap = f.price * 0.85;
          if (budget && budget > 0) priceCap = Math.max(priceCap, budget * 0.5);
        }
        break;
    }
  }

  const theirLabel = labelFor(gender);
  const seenUrls = new Set(feedback.map((f) => f.url));

  return (p: ProductLike): string | null => {
    if (seenUrls.has(p.url)) return "already marked not for them";
    if (p.price !== null && p.price > priceCap) return "too expensive last time";
    const type = productType(p.title);
    if (!type) return null;
    if (blockedTypes.has(type)) return `no more ${type}s`;
    if (blockedStoreTypes.has(`${p.store.toLowerCase()}|${type}`)) return "not their style";
    // Only skip versions clearly made for someone else; plain items (most desk mats) stay
    if (genderCheckTypes.has(type) && p.audience && p.audience !== theirLabel && p.audience !== "unisex") {
      return `${type} not clearly made for them`;
    }
    return null;
  };
}
