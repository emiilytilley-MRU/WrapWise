export type Person = {
  id: string;
  name: string;
  relationship: string;
  relationship_detail?: string | null; // e.g. "Brother" (optional, added later)
  budget: number | null;
  interests: string | null;
  dislikes: string | null;
  age_range: string | null;
  gender: string | null;
  occasion_budgets: Record<string, number> | null;
  // wrap: the wrapping allowance in $ when "Include wrapping" is on for that occasion
  occasion_settings: Record<string, { date?: string; leadDays?: number; yearly?: boolean; wrap?: number }> | null;
  custom_occasions: string[] | null;
  feedback: Feedback[] | null;
  wishes?: Wish[] | null; // things they've said they want or need (optional, added later)
  shared_saved?: boolean | null; // true: one saved list across every occasion (default: a list per occasion)
  created_at?: string;
};

// Something the person mentioned wanting: general ("needs athletic wear") or specific ("Saje lavender candle")
export type Wish = { id: string; text: string; at: string };

// A gift the user marked "More like this" (like) or "Less like this" (dislike), and why.
// Feedback saved before likes existed has no kind, and counts as a dislike.
export type Feedback = {
  kind?: "like" | "dislike";
  url: string;
  title: string;
  reason: string;
  occasion: string;
  at: string;
  store?: string;
  price?: number | null;
  idea?: string;
};

export function isLike(f: { kind?: string }) {
  return f.kind === "like";
}

// What each agent did during one search (for the "How we picked these" panel)
export type SearchStats = {
  ideas: string[];
  storesSearched: number;
  productsFound: number;
  usedBigRetailers: boolean;
  rush: boolean;
  genderFiltered: number;
  feedbackFiltered?: number;
  unavailableFiltered?: number;
  toppedUp?: boolean; // the automatic top-up looked further because few gifts passed review // big-retailer items skipped because they're no longer for sale
  // Don't-repeat memory: how many products were skipped, and why (older searches don't have this)
  skipped?: { received: number; shown: number; disliked: number };
  reviewed: number;
  passed: number;
  removedExamples: { title: string; note: string }[];
};

export type Idea = {
  interest: string;
  idea: string;
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  mustInclude?: string[];
  isDigital?: boolean; // last-minute mode: e-gift card, online class, experience
};

export type Plan = {
  summary: string;
  ideas: Idea[];
  categories: string[];
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  budgetMax: number;
};

export type Product = {
  title: string;
  store: string;
  price: number | null;
  priceFrom?: boolean; // shown as "From $X": several versions, this is the lowest
  wasPrice?: number; // on sale: the regular price (price is the sale price)
  url: string;
  image: string | null;
  idea?: string;
  shipNote?: string;
  bigStore?: boolean; // from a big store or chain (not a small shop)
  audience?: string;
  why?: string; // short "Why this gift" note tied to the person's interests
  fast?: "pickup" | "digital"; // last-minute mode: in-store pickup or a digital/instant gift
  seen?: boolean; // shown in an earlier search (still allowed, just ranked lower)
};

export type Bundle = { items: Product[]; total: number };
export type Pick = { product: Product; reason: string };
export type PairPick = { bundle: Bundle; reason: string };
export type GiftSet = { theme: string; reason: string; items: Product[]; total: number };

export type GiftSearch = {
  id: string;
  person_id: string;
  occasion: string;
  request: string | null;
  plan: Plan | null;
  intro: string | null;
  picks: Pick[];
  pair: PairPick | null;
  sets: GiftSet[] | null;
  stats: SearchStats | null;
  products: Product[];
  bundles: Bundle[];
  wrap_allowance?: number | null; // set when the search was run with wrapping on
  wraps?: WrapIdea[] | null; // Wrap Stylist ideas, one per top pick (saved so they never re-run)
  created_at: string;
};

// One wrap idea from the Wrap Stylist agent (prices are estimates in CAD)
export type WrapIdea = {
  url: string; // the top pick it's for
  title: string;
  style: string;
  supplies: { item: string; price: number }[];
  steps: string[];
  minutes: number;
  total: number;
};

export type KeptGift = {
  id: string;
  person_id: string;
  occasion: string;
  url: string;
  product: Product;
  bought: boolean;
  bought_at: string | null;
  created_at: string;
};
