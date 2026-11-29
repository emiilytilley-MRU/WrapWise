export type Person = {
  id: string;
  name: string;
  relationship: string;
  budget: number | null;
  interests: string | null;
  dislikes: string | null;
  age_range: string | null;
  gender: string | null;
  occasion_budgets: Record<string, number> | null;
  occasion_settings: Record<string, { date?: string; leadDays?: number; yearly?: boolean }> | null;
  custom_occasions: string[] | null;
  created_at?: string;
};

export type Idea = {
  interest: string;
  idea: string;
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  mustInclude?: string[];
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
  url: string;
  image: string | null;
  idea?: string;
  shipNote?: string;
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
  products: Product[];
  bundles: Bundle[];
  created_at: string;
};

export type KeptGift = {
  id: string;
  person_id: string;
  occasion: string;
  url: string;
  product: Product;
  created_at: string;
};
