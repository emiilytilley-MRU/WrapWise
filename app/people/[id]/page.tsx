"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import AppHeader from "@/components/AppHeader";
import GiftCard, { GiftIcon } from "@/components/GiftCard";
import PersonForm, { toPersonRow, valuesFromPerson, type PersonValues } from "@/components/PersonForm";
import { allOccasions, relationshipLabel } from "@/lib/occasions";
import { calendarFile, formatDay, inDays, timingFor, type Timing } from "@/lib/dates";
import CartLoader from "@/components/CartLoader";
import EmptyState from "@/components/EmptyState";
import { interestTip } from "@/lib/interestTips";
import InfoTip from "@/components/InfoTip";

const URGENCY: Record<Timing["urgency"], { label: string; className: string }> = {
  late: { label: "Past your need-by date", className: "bg-red-50 text-red-700" },
  rush: { label: "Short on time", className: "bg-accent text-white" },
  soon: { label: "Order this week", className: "bg-accent/15 text-accent" },
  normal: { label: "Plenty of time", className: "bg-brand/10 text-brand" },
};
import { isLike } from "@/lib/types";
import type { Feedback, GiftSearch, GiftSet, KeptGift, Person, Pick, Plan, Product, SearchStats, Wish, WrapIdea } from "@/lib/types";
import { storeName } from "@/lib/stores";
import AgentPanel from "@/components/AgentPanel";
import { WrapIdeas, WrappingSettings, budgetSplit } from "@/components/Wrapping";
import ShareButton from "@/components/ShareButton";
import ShareDialog from "@/components/ShareDialog";

const supabase = createClient();

const ALL_SAVED = "__all__";

// One-click ways to steer a new search
const REFINES = [
  { label: "Cheaper", request: "cheaper options, well under the budget" },
  { label: "More practical", request: "more practical, everyday-useful gifts" },
  { label: "Experience gifts", request: "experiences or activities instead of things" },
  { label: "Something handmade", request: "handmade or small-batch gifts" },
  { label: "Surprise me", request: "something unexpected they wouldn't buy for themselves" },
];

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;


// How many recent searches' items are hidden from a new search
const RECENT_SEARCHES = 2;

type Step = "plan" | "scout" | "curate" | "more" | "wrap" | "save";

const STEPS: { key: Step; label: string }[] = [
  { key: "plan", label: "Planning gift ideas" },
  { key: "scout", label: "Searching Canadian stores" },
  { key: "curate", label: "Reviewing and picking favourites" },
  { key: "more", label: "Looking further for more options" },
  { key: "wrap", label: "Styling wrap ideas" },
  { key: "save", label: "Saving results" },
];

// The wrapping allowance for an occasion ($), or 0 when wrapping is off
function wrapFor(person: Person, occasion: string): number {
  return person.occasion_settings?.[occasion]?.wrap ?? 0;
}

async function postJSON(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

// "Skipped 3 gifts they've already received · 5 shown in earlier searches"
function skippedNote(sk: { received: number; shown: number; disliked: number }) {
  const parts = [
    sk.received > 0 ? `${sk.received} gift${sk.received === 1 ? "" : "s"} they've already received` : "",
    sk.shown > 0 ? `${sk.shown} already on your saved list` : "",
    sk.disliked > 0 ? `${sk.disliked} like ones you marked Less like this` : "",
  ].filter(Boolean);
  return parts.length ? `Skipped ${parts.join(" · ")}` : "";
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
}

function splitList(text: string | null): string[] {
  return (text ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

// The budget for an occasion: its own budget if set, otherwise the usual budget
function budgetFor(person: Person, occasion: string): number | null {
  return person.occasion_budgets?.[occasion] ?? person.budget;
}

function PersonProfile() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState<string | null>(null);
  const [person, setPerson] = useState<Person | null>(null);
  const [searches, setSearches] = useState<GiftSearch[]>([]);
  const [kept, setKept] = useState<KeptGift[]>([]);
  const [occasion, setOccasion] = useState("");
  const [activeSearchId, setActiveSearchId] = useState<string | null>(null);
  const [request, setRequest] = useState("");
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [suggestions, setSuggestions] = useState<{ interest: string; because: string }[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [wishDraft, setWishDraft] = useState("");
  const [budgetDraft, setBudgetDraft] = useState<string | null>(null);
  // Last-minute mode: null = automatic (on when the need-by date is close), or the user's choice
  const [lastMinuteChoice, setLastMinuteChoice] = useState<boolean | null>(null);
  const [lookingFurther, setLookingFurther] = useState(false); // the automatic top-up is running
  // "Now" for the spending tracker, read once so the page renders the same way each time
  const [now] = useState(() => Date.now());

  // Load the person, their saved searches and kept gifts
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        router.push("/login");
        return;
      }
      setEmail(data.user.email ?? "");

      const [personRes, searchRes, keptRes] = await Promise.all([
        supabase.from("people").select("*").eq("id", id).single(),
        supabase.from("gift_searches").select("*").eq("person_id", id).order("created_at", { ascending: false }),
        supabase.from("kept_gifts").select("*").eq("person_id", id).order("created_at", { ascending: false }),
      ]);

      if (personRes.error || !personRes.data) {
        setNotFound(true);
        return;
      }
      setPerson(personRes.data);
      const list = allOccasions(
        personRes.data.relationship,
        personRes.data.custom_occasions,
        personRes.data.relationship_detail
      );
      const fromLink = searchParams.get("occasion");
      setOccasion(fromLink && list.includes(fromLink) ? fromLink : list[0]);
      // "Add a date" links open the edit form straight away
      if (searchParams.get("edit") === "1") setEditing(true);
      setSearches(searchRes.data ?? []);
      setKept(keptRes.data ?? []);
    });
  }, [id, router, searchParams]);

  const occasionSearches = searches.filter((s) => s.occasion === occasion);
  const active = occasionSearches.find((s) => s.id === activeSearchId) ?? occasionSearches[0] ?? null;
  const occasionKept = kept.filter((k) => k.occasion === occasion);
  // Option per person: one saved list across every occasion, or (default) a separate list per occasion
  const sharedSaved = Boolean(person?.shared_saved);
  const listKept = sharedSaved ? kept : occasionKept;
  const keptUrls = new Set(listKept.map((k) => k.url));

  function switchOccasion(o: string) {
    setOccasion(o);
    setBudgetDraft(null);
    setLastMinuteChoice(null);
    setActiveSearchId(null);
    setRequest("");
    setError("");
  }

  async function saveProfile(values: PersonValues) {
    if (!person) return;
    setSavingProfile(true);
    setProfileError("");
    const { data, error: updateError } = await supabase
      .from("people")
      .update(toPersonRow(values))
      .eq("id", person.id)
      .select()
      .single();
    setSavingProfile(false);
    if (updateError) {
      setProfileError(updateError.message);
      return;
    }
    setPerson(data);
    setEditing(false);
    // If the relationship changed, the occasion list may have changed too
    const list = allOccasions(data.relationship, data.custom_occasions, data.relationship_detail);
    if (occasion !== ALL_SAVED && !list.includes(occasion)) switchOccasion(list[0]);
  }

  // Runs all 4 agents, then saves the results
  async function runSearch(requestOverride?: string) {
    if (!person) return;
    setError("");
    setLookingFurther(false);
    const requestText = (requestOverride ?? request).trim();

    // Gifts shown in the last 2 searches for this occasion: still allowed, but ranked below new finds,
    // so using WrapWise more never means fewer results
    // Learning is shared across every occasion for this person: recent searches for this occasion
    // first, then their other occasions (sorted newest first by the database)
    const recentSearches = [
      ...occasionSearches.slice(0, RECENT_SEARCHES),
      ...searches.filter((s) => s.occasion !== occasion).slice(0, RECENT_SEARCHES),
    ];
    const seenProducts: Product[] = recentSearches.flatMap((s) => [
      ...(s.picks ?? []).map((p) => p.product),
      ...(s.products ?? []),
      ...(s.bundles ?? []).flatMap((b) => b.items),
      ...(s.sets ?? []).flatMap((set) => set.items),
    ]);
    // Gifts they've already received: bought for any occasion, or kept for them in a past year
    const receivedProducts = kept
      .filter((k) => k.bought || now - new Date(k.created_at).getTime() > YEAR_MS)
      .map((k) => k.product);
    // Also skip anything marked "Less like this"
    const disliked = (person.feedback ?? []).filter((f) => !isLike(f));
    // Taste: gifts saved (♡) for this person on any occasion, plus ones marked "More like this".
    // They guide the search, but the exact same items are never shown again.
    const receivedUrlSet = new Set(receivedProducts.map((p) => p.url));
    // Saved gifts from EVERY occasion teach the search (this occasion's first), even when the saved
    // lists are kept separate. The switch only changes how the lists are shown.
    const savedProducts = [
      ...kept.filter((k) => k.occasion === occasion),
      ...kept.filter((k) => k.occasion !== occasion),
    ]
      .filter((k) => !receivedUrlSet.has(k.url))
      .map((k) => k.product);
    const likedItems = (person.feedback ?? []).filter(isLike);
    const tasteItems = [
      ...savedProducts.map((p) => ({ title: p.title, url: p.url, idea: p.idea, store: p.store })),
      ...likedItems.map((f) => ({ title: f.title, url: f.url, idea: (f as { idea?: string }).idea, store: f.store })),
    ];
    const taste = [...new Map(tasteItems.map((t) => [t.url, t])).values()].slice(0, 15);
    const skip = {
      received: [...new Set(receivedProducts.map((p) => p.url))],
      receivedItems: receivedProducts.map((p) => ({ title: p.title, url: p.url, store: p.store })),
      shown: [] as string[],
      seen: [...new Set(seenProducts.map((p) => p.url))],
      disliked: [...new Set(disliked.map((f) => f.url))],
      saved: taste.map((t) => ({ title: t.title, url: t.url, store: t.store })),
    };
    const avoid = [...new Set(seenProducts.map((p) => p.title))].slice(0, 15);
    const received = [...new Set(receivedProducts.map((p) => p.title))].slice(0, 20);
    // Conditional: how much time is left changes what the agents look for
    const t = timingFor(occasion, person.occasion_settings);
    const timing = t ? { daysLeft: t.daysLeft, urgency: t.urgency, needBy: formatDay(t.needBy) } : null;
    // Automatic: on when the order-by date is close, or the occasion itself is a week or less away
    const lastMinute = lastMinuteChoice ?? (t?.urgency === "rush" || t?.urgency === "late" || (t !== null && t.daysUntilOccasion <= 7));
    // Conditional: with wrapping on, the gift budget is the budget minus the wrap allowance,
    // so the gift plus wrapping never goes over the budget
    const fullBudget = budgetFor(person, occasion);
    const wrapAllowance = wrapFor(person, occasion);
    if (wrapAllowance > 0 && (fullBudget === null || fullBudget - wrapAllowance < 5)) {
      setError(
        fullBudget === null
          ? "Set a budget for this occasion to include wrapping, or turn wrapping off."
          : "The wrap allowance leaves too little for the gift. Pick a smaller allowance or raise the budget."
      );
      return;
    }
    const giftBudget = wrapAllowance > 0 && fullBudget !== null ? fullBudget - wrapAllowance : fullBudget;
    const searchPerson = {
      ...person,
      budget: giftBudget,
      occasion,
      request: requestText,
      timing,
      received,
      lastMinute,
      taste: taste.map((t) => (t.idea ? `${t.title} (idea: ${t.idea})` : t.title)),
    };

    try {
      // Agent 1: Profiler
      setStep("plan");
      const plan: Plan = await postJSON("/api/profiler", { ...searchPerson, avoid });

      // Agent 2: Product Scout
      setStep("scout");
      const scout = await postJSON("/api/scout", {
        plan,
        skip,
        timing,
        lastMinute,
        gender: person.gender,
        ageRange: person.age_range,
        occasion,
        feedback: person.feedback ?? [],
        request: requestText,
      });
      let products: Product[] = scout.products ?? [];
      const extras: Product[] = scout.extras ?? [];

      // Agents 3 and 4: Review Analyst and Gift Curator
      let intro = "";
      let picks: Pick[] = [];
      let sets: GiftSet[] = [];
      let review = { reviewed: products.length + extras.length, passed: products.length, removedExamples: [] as { title: string; note: string }[] };
      const reviewAndPick = async (items: Product[], cheaper: Product[]) => {
        try {
          const curated = await postJSON("/api/curate", { person: searchPerson, plan, products: items, extras: cheaper, bundles: [] });
          intro = curated.intro ?? "";
          picks = curated.picks ?? [];
          sets = curated.sets ?? [];
          if (curated.stats) review = curated.stats;
          // Only keep products that passed the review (even when too few passed for top picks)
          products = Array.isArray(curated.approved) ? curated.approved : items;
        } catch {
          // If the review step fails, still save the store results
          products = items;
        }
      };
      if (products.length + extras.length > 0) {
        setStep("curate");
        await reviewAndPick(products, extras);
      }

      // Conditional: automatic top-up. If the results are thin (fewer than 3 top picks, fewer than 6
      // gifts in total, or gifts from fewer than 3 stores), look further once, using the same gift
      // ideas (no new Profiler call): every store in each category, each store's next 250 products,
      // and cheaper items on their own. Then review everything together.
      const firstResults = new Map([...picks.map((pk) => pk.product), ...products].map((p) => [p.url, p]));
      const firstStores = new Set([...firstResults.values()].map((p) => p.store));
      // Also thin when the gifts cover fewer than 4 of their interests (all PC gear for someone who also
      // loves hockey and climbing): then the top-up looks further for the interests that found nothing
      const interestOfIdea = new Map((plan.ideas ?? []).map((i) => [i.idea, i.interest.toLowerCase()]));
      const coveredInterests = new Set(
        [...firstResults.values()].map((p) => interestOfIdea.get(p.idea ?? "")).filter(Boolean)
      );
      const allInterests = new Set((plan.ideas ?? []).map((i) => i.interest.toLowerCase()));
      const fewInterests = coveredInterests.size < Math.min(4, allInterests.size);
      const thinResults = picks.length < 3 || firstResults.size < 6 || firstStores.size < 3 || fewInterests;
      let toppedUp = false;
      if (thinResults) {
        setLookingFurther(true);
        setStep("more");
        try {
          const firstPass = [...(scout.products ?? []), ...extras];
          // When it's about variety, only the interests that found nothing are searched again
          const missing = (plan.ideas ?? []).filter((i) => !coveredInterests.has(i.interest.toLowerCase()));
          const widerPlan = fewInterests && missing.length > 0 ? { ...plan, ideas: missing } : plan;
          const wider = await postJSON("/api/scout", {
            plan: widerPlan,
            // Only new products: skip what this search already found
            skip: { ...skip, shown: firstPass.map((p) => p.url) },
            timing,
            lastMinute,
            widen: true,
            gender: person.gender,
            ageRange: person.age_range,
            occasion,
            feedback: person.feedback ?? [],
            request: requestText,
          });
          const moreProducts: Product[] = wider.products ?? [];
          const moreExtras: Product[] = wider.extras ?? [];
          if (moreProducts.length + moreExtras.length > 0) {
            toppedUp = true;
            await reviewAndPick([...(scout.products ?? []), ...moreProducts], [...extras, ...moreExtras]);
          }
        } catch {
          // The top-up is a bonus: if it fails, keep the first results
        }
      }

      // Agent 5: Wrap Stylist (only when wrapping is on). If it fails, the gifts are still saved.
      let wraps: WrapIdea[] = [];
      if (wrapAllowance > 0 && picks.length > 0) {
        setStep("wrap");
        try {
          const styled = await postJSON("/api/wrap", {
            person: searchPerson,
            picks: picks.map((pk) => pk.product),
            allowance: wrapAllowance,
            lastMinute,
          });
          wraps = styled.wraps ?? [];
        } catch {
          wraps = [];
        }
      }

      const stats: SearchStats = {
        ideas: (plan.ideas ?? []).map((i) => i.idea),
        storesSearched: scout.stats?.storesSearched ?? 0,
        productsFound: scout.stats?.productsFound ?? products.length + extras.length,
        usedBigRetailers: Boolean(scout.stats?.usedBigRetailers),
        rush: Boolean(scout.stats?.rush),
        genderFiltered: scout.stats?.genderFiltered ?? 0,
        feedbackFiltered: scout.stats?.feedbackFiltered ?? 0,
        unavailableFiltered: scout.stats?.unavailableFiltered ?? 0,
        skipped: scout.stats?.skipped,
        toppedUp,
        reviewed: review.reviewed,
        passed: review.passed,
        removedExamples: review.removedExamples,
      };

      // Save so it loads instantly next time (no Gemini calls)
      setStep("save");
      const { data, error: saveError } = await supabase
        .from("gift_searches")
        .insert({
          person_id: person.id,
          occasion,
          request: requestText || null,
          plan,
          intro,
          picks,
          pair: null,
          sets,
          products,
          bundles: [],
          stats,
          // Only sent with wrapping on, so searches without wrapping work even before the new columns exist
          ...(wrapAllowance > 0 ? { wrap_allowance: wrapAllowance, wraps } : {}),
        })
        .select()
        .single();
      if (saveError) throw new Error(saveError.message);

      setSearches([data, ...searches]);
      setActiveSearchId(data.id);
      setRequest("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setStep(null);
    }
  }

  // Open Edit profile and scroll up to it
  function openEdit() {
    setEditing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Save a budget for just this occasion, right from the search box
  // Turn wrapping on/off for this occasion (0 = off), saved on the person
  async function saveWrap(amount: number) {
    if (!person) return;
    const settings = { ...(person.occasion_settings ?? {}) };
    const { wrap: _oldWrap, ...rest } = settings[occasion] ?? {};
    void _oldWrap;
    const entry = amount > 0 ? { ...rest, wrap: amount } : rest;
    const next = Object.fromEntries(Object.entries(settings).filter(([o]) => o !== occasion));
    if (Object.keys(entry).length > 0) next[occasion] = entry;
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ occasion_settings: next })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) setError(updateError.message);
    else setPerson(data);
  }

  async function saveOccasionBudget() {
    if (!person || budgetDraft === null) return;
    const amount = Number(budgetDraft);
    const budgets = { ...(person.occasion_budgets ?? {}) };
    if (budgetDraft.trim() === "" || !(amount > 0)) delete budgets[occasion];
    else budgets[occasion] = Math.round(amount * 100) / 100;
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ occasion_budgets: budgets })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPerson(data);
    setBudgetDraft(null);
  }

  async function toggleBought(k: KeptGift) {
    const bought = !k.bought;
    const { data, error: updateError } = await supabase
      .from("kept_gifts")
      .update({ bought, bought_at: bought ? new Date().toISOString() : null })
      .eq("id", k.id)
      .select()
      .single();
    if (updateError) setError(updateError.message);
    else setKept((prev) => prev.map((x) => (x.id === k.id ? data : x)));
  }

  // Save feedback on the person's profile (replacing any earlier feedback on the same gift)
  async function saveFeedback(product: Product, entry: Feedback | null) {
    if (!person) return;
    const rest = (person.feedback ?? []).filter((f) => f.url !== product.url);
    const feedback = (entry ? [...rest, entry] : rest).slice(-40);
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ feedback })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) setError(updateError.message);
    else setPerson(data);
  }

  // "More like this": tap again to undo
  async function toggleLike(product: Product) {
    const already = (person?.feedback ?? []).some((f) => f.url === product.url && isLike(f));
    await saveFeedback(
      product,
      already
        ? null
        : {
            kind: "like",
            url: product.url,
            title: product.title,
            reason: "More like this",
            occasion,
            at: new Date().toISOString(),
            store: product.store,
            price: product.price,
            idea: product.idea,
          }
    );
  }

  // "Less like this", with a reason, so future searches learn from it
  async function notForThem(product: Product, reason: string) {
    await saveFeedback(product, {
      kind: "dislike",
      url: product.url,
      title: product.title,
      reason,
      occasion,
      at: new Date().toISOString(),
      // Saved so future searches can skip similar products from this store or price
      store: product.store,
      price: product.price,
      idea: product.idea,
    });
  }

  async function removeKept(keptId: string) {
    const { error: delError } = await supabase.from("kept_gifts").delete().eq("id", keptId);
    if (delError) setError(delError.message);
    else setKept((prev) => prev.filter((k) => k.id !== keptId));
  }

  async function toggleKeep(product: Product) {
    if (!person) return;
    const existing = listKept.find((k) => k.url === product.url);
    if (existing) {
      await removeKept(existing.id);
      return;
    }
    const saved: Product = {
      title: product.title,
      store: product.store,
      price: product.price,
      url: product.url,
      image: product.image,
      ...(product.why ? { why: product.why } : {}),
      ...(product.fast ? { fast: product.fast } : {}),
      ...(product.priceFrom ? { priceFrom: true } : {}),
      ...(product.wasPrice ? { wasPrice: product.wasPrice } : {}),
    };
    const { data, error: keepError } = await supabase
      .from("kept_gifts")
      .insert({ person_id: person.id, occasion, url: product.url, product: saved })
      .select()
      .single();
    if (keepError) setError(keepError.message);
    else setKept((prev) => [data, ...prev]);
  }

  // Turn the shared saved list on or off for this person
  async function setSharedSaved(on: boolean) {
    if (!person) return;
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ shared_saved: on })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) setError(`Couldn't change the saved list setting: ${updateError.message}`);
    else setPerson(data);
  }

  // Wish list: saved on the person so every future search sees it
  async function saveWishes(wishes: Wish[]) {
    if (!person) return;
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ wishes })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) setProfileError(updateError.message);
    else setPerson(data);
  }

  async function addWish() {
    const text = wishDraft.trim().replace(/\s+/g, " ").slice(0, 120);
    if (!text || !person) return;
    const current = person.wishes ?? [];
    if (current.some((w) => w.text.toLowerCase() === text.toLowerCase())) {
      setWishDraft("");
      return;
    }
    setWishDraft("");
    await saveWishes([...current, { id: crypto.randomUUID(), text, at: new Date().toISOString() }].slice(-20));
  }

  async function removeWish(id: string) {
    await saveWishes((person?.wishes ?? []).filter((w) => w.id !== id));
  }

  // Ask Gemini for related interests the person may also like
  async function getSuggestions() {
    if (!person) return;
    setSuggesting(true);
    setProfileError("");
    try {
      const data = await postJSON("/api/suggest-interests", person);
      setSuggestions(data.suggestions ?? []);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Couldn't get suggestions");
    } finally {
      setSuggesting(false);
    }
  }

  // Add a suggested interest to the person's profile
  async function addInterest(interest: string) {
    if (!person) return;
    const list = splitList(person.interests);
    if (!list.some((i) => i.toLowerCase() === interest.toLowerCase())) list.push(interest);
    const { data, error: updateError } = await supabase
      .from("people")
      .update({ interests: list.join(", ") })
      .eq("id", person.id)
      .select()
      .single();
    if (updateError) {
      setProfileError(updateError.message);
      return;
    }
    setPerson(data);
    setSuggestions((prev) => prev.filter((s) => s.interest !== interest));
  }

  async function deletePerson() {
    if (!person) return;
    if (!window.confirm(`Delete ${person.name} and all their saved gifts? This can't be undone.`)) return;
    const { error: delError } = await supabase.from("people").delete().eq("id", person.id);
    if (delError) setProfileError(delError.message);
    else router.push("/people");
  }

  if (notFound) {
    return (
      <>
        <AppHeader email={email} />
        <main className="mx-auto w-full max-w-6xl px-6 py-10">
          <EmptyState
            icon="people"
            text="We couldn't find that person. They may have been deleted."
            action={{ label: "Back to My People", href: "/people" }}
          />
        </main>
      </>
    );
  }

  if (!person) {
    return (
      <>
        <AppHeader email={email} />
        <main className="mx-auto w-full max-w-6xl px-6 py-16">
          <CartLoader label="Loading..." />
        </main>
      </>
    );
  }

  const firstName = person.name.split(" ")[0];
  const occasions = allOccasions(person.relationship, person.custom_occasions, person.relationship_detail);
  const interestList = splitList(person.interests);
  const dislikeList = splitList(person.dislikes);
  const isAllSaved = occasion === ALL_SAVED;
  const currentBudget = isAllSaved ? null : budgetFor(person, occasion);
  // Gifts marked "Less like this" are hidden from results; liked ones are highlighted
  const hiddenUrls = new Set((person.feedback ?? []).filter((f) => !isLike(f)).map((f) => f.url));
  const likedUrls = new Set((person.feedback ?? []).filter(isLike).map((f) => f.url));
  const occasionFeedback = (person.feedback ?? []).filter((f) => f.occasion === occasion);
  // "More ideas" leaves out anything already shown in top picks or gift sets
  const shownUrls = new Set([
    ...(active?.picks ?? []).map((p) => p.product.url),
    ...(active?.sets ?? []).flatMap((set) => set.items.map((p) => p.url)),
  ]);
  // More ideas take turns between gift ideas (one keyboard thing, one hockey thing, one climbing
  // thing...) so a long run of the same kind never fills the list
  const moreIdeas = (() => {
    const left = (active?.products ?? []).filter((p) => !shownUrls.has(p.url) && !hiddenUrls.has(p.url));
    const groups = new Map<string, Product[]>();
    for (const p of left) groups.set(p.idea ?? p.url, [...(groups.get(p.idea ?? p.url) ?? []), p]);
    const out: Product[] = [];
    for (let round = 0; out.length < left.length; round++)
      for (const g of groups.values()) if (g[round]) out.push(g[round]);
    return out;
  })();
  const currentWrap = isAllSaved ? 0 : wrapFor(person, occasion);
  // The wrap step only shows when wrapping is on, and "looking further" only when the top-up runs
  const steps = STEPS.filter((s) => (s.key !== "wrap" || currentWrap > 0) && (s.key !== "more" || lookingFurther));
  const stepIndex = step ? steps.findIndex((s) => s.key === step) : -1;
  const currentTiming = isAllSaved ? null : timingFor(occasion, person.occasion_settings);
  const autoLastMinute =
    currentTiming?.urgency === "rush" ||
    currentTiming?.urgency === "late" ||
    (currentTiming != null && currentTiming.daysUntilOccasion <= 7);
  const lastMinuteOn = lastMinuteChoice ?? autoLastMinute;
  const visiblePicks = (active?.picks ?? []).filter((p) => !hiddenUrls.has(p.product.url));
  const visibleSets = (active?.sets ?? []).filter((set) => set.items.every((p) => !hiddenUrls.has(p.url)));
  const spent = occasionKept
    .filter((k) => k.bought && k.bought_at && now - new Date(k.bought_at).getTime() < YEAR_MS)
    .reduce((sum, k) => sum + (k.product.price ?? 0), 0);

  // Download a calendar reminder for one week before the need-by date
  function downloadReminder() {
    if (!person || !currentTiming) return;
    const blob = new Blob([calendarFile(person.name, occasion, currentTiming)], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${person.name.split(" ")[0]}-${occasion.replace(/\W+/g, "-")}-reminder.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Kept gifts grouped by occasion, for the All saved tab
  const keptOccasions = [...occasions, ...new Set(kept.map((k) => k.occasion))].filter(
    (o, i, list) => list.indexOf(o) === i && kept.some((k) => k.occasion === o)
  );

  return (
    <>
      <AppHeader email={email} />
      <main className="mx-auto w-full max-w-6xl px-6 py-8">
        <Link href="/people" className="text-meta text-muted hover:text-brand">
          ← My People
        </Link>

        {/* Profile header, or the edit form */}
        {editing ? (
          <div className="mt-4">
            <PersonForm
              title={`Edit ${firstName}'s profile`}
              initial={valuesFromPerson(person)}
              submitLabel="Save changes"
              saving={savingProfile}
              error={profileError}
              showOccasionBudgets
              onSubmit={saveProfile}
              onCancel={() => {
                setEditing(false);
                setProfileError("");
              }}
            />
            <button onClick={deletePerson} className="mt-3 text-meta text-muted hover:text-red-600">
              Delete {person.name}
            </button>
          </div>
        ) : (
          <section className="mt-4 rounded-2xl border border-line border-t-4 border-t-accent bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-title">{person.name}</h1>
                <span className="rounded-full bg-brand/10 px-3 py-1 text-meta font-medium text-brand">
                  {relationshipLabel(person.relationship, person.relationship_detail)}
                </span>
                {person.gender && (
                  <span className="rounded-full border border-line px-3 py-1 text-meta text-muted">{person.gender}</span>
                )}
                {person.age_range && (
                  <span className="rounded-full bg-accent/10 px-3 py-1 text-meta font-medium text-accent">{person.age_range}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSharing(true)}
                  className="rounded-full bg-accent px-4 py-2 text-meta font-medium text-white hover:opacity-90"
                >
                  Share gifts
                </button>
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-full border border-line px-4 py-2 text-meta font-medium hover:border-brand hover:text-brand"
                >
                  Edit profile
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 text-meta sm:grid-cols-3">
              <div>
                <p className="font-medium text-muted">Usual budget</p>
                <p className="mt-1 text-subheading font-semibold">{person.budget !== null ? `$${person.budget}` : "Not set"}</p>
                {Object.keys(person.occasion_budgets ?? {}).length > 0 && (
                  <p className="mt-1 text-muted">
                    {Object.entries(person.occasion_budgets ?? {})
                      .map(([o, amount]) => `${o} $${amount}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <div>
                <p className="font-medium text-muted">Interests</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {interestList.length === 0 && (
                    <button onClick={openEdit} className="font-medium text-brand hover:underline">
                      + Add interests
                    </button>
                  )}
                  {interestList.map((i) => (
                    <span key={i} className="rounded-full bg-cream px-3 py-1 text-ink">
                      {i}
                    </span>
                  ))}
                </div>
                {interestTip(interestList) && (
                  <p className="mt-2 flex items-start gap-1.5 text-muted">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true">
                      <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
                    </svg>
                    <span>
                      {interestTip(interestList)}{" "}
                      <button onClick={openEdit} className="font-medium text-brand hover:underline">
                        Edit
                      </button>
                    </span>
                  </p>
                )}
              </div>
              <div>
                <p className="font-medium text-muted">Dislikes</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {dislikeList.length === 0 && <span className="text-muted">None</span>}
                  {dislikeList.map((d) => (
                    <span key={d} className="rounded-full border border-line px-3 py-1 text-muted">
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Wish list: things they've mentioned wanting */}
            <div className="mt-6 border-t border-line pt-5 text-meta">
              <p className="flex items-center gap-2 font-semibold">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" className="h-4 w-4 text-accent" aria-hidden="true">
                  <path d="m12 3 2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.3l-5.4 2.9 1.2-5.9L3.4 9.2l6-.7L12 3Z" />
                </svg>
                Wish list
                <InfoTip label="About the wish list">
                  Save anything {firstName} mentions wanting, even months early. It can be general (&quot;needs athletic
                  wear&quot;) or specific (&quot;Saje lavender candle&quot;). Every gift search looks for these first.
                </InfoTip>
              </p>
              {(person.wishes ?? []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {(person.wishes ?? []).map((w) => (
                    <span key={w.id} className="inline-flex items-center gap-1 rounded-full bg-accent/10 py-1 pl-3 pr-1.5 text-ink">
                      {w.text}
                      <button
                        onClick={() => removeWish(w.id)}
                        aria-label={`Remove ${w.text}`}
                        className="flex h-5 w-5 items-center justify-center rounded-full text-muted hover:bg-white hover:text-red-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addWish();
                }}
                className="mt-2 flex gap-2"
              >
                <input
                  value={wishDraft}
                  onChange={(e) => setWishDraft(e.target.value)}
                  maxLength={120}
                  placeholder={`Add a wish, e.g. "running shoes"`}
                  className="min-w-0 flex-1 rounded-lg border border-line bg-white px-3 py-1.5 outline-none focus:border-brand"
                />
                <button
                  type="submit"
                  disabled={!wishDraft.trim()}
                  className="shrink-0 rounded-full border border-accent px-4 py-1.5 font-medium text-accent hover:bg-accent/5 disabled:opacity-50"
                >
                  Add
                </button>
              </form>
            </div>

            {/* Suggested interests */}
            <div className="mt-6 border-t border-line pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-meta font-semibold">Suggested interests</p>
                  <p className="text-meta text-muted">
                    Related interests {firstName} may also like. Adding them gives the search more to work with.
                  </p>
                </div>
                <button
                  onClick={getSuggestions}
                  disabled={suggesting}
                  className="rounded-full border border-accent px-4 py-2 text-meta font-medium text-accent hover:bg-accent/5 disabled:opacity-50"
                >
                  {suggesting ? "Thinking..." : suggestions.length > 0 ? "Suggest different ones" : "Suggest interests"}
                </button>
              </div>
              {suggestions.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button
                      key={s.interest}
                      onClick={() => addInterest(s.interest)}
                      title={`Add ${s.interest}`}
                      className="group rounded-xl border border-dashed border-accent/50 bg-white px-3 py-2 text-left text-meta hover:border-accent hover:bg-accent/5"
                    >
                      <span className="font-medium text-accent">+ {s.interest}</span>
                      {s.because && <span className="block text-meta text-muted">{s.because}</span>}
                    </button>
                  ))}
                </div>
              )}
              {profileError && <p className="mt-3 text-meta text-red-600">{profileError}</p>}
            </div>
          </section>
        )}

        {/* Occasion tabs + All saved */}
        <nav className="mt-8 flex flex-wrap gap-2 border-b border-line">
          {occasions.map((o) => {
            const count = kept.filter((k) => k.occasion === o).length;
            const isActive = o === occasion;
            return (
              <button
                key={o}
                onClick={() => switchOccasion(o)}
                disabled={step !== null}
                className={`-mb-px border-b-2 px-4 py-3 text-meta font-medium transition ${
                  isActive ? "border-brand text-brand" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {o}
                {count > 0 && (
                  <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-meta text-accent">♥ {count}</span>
                )}
              </button>
            );
          })}
          <button
            onClick={openEdit}
            disabled={step !== null}
            className="-mb-px border-b-2 border-transparent px-4 py-3 text-meta font-medium text-accent hover:text-ink"
          >
            + Add occasion
          </button>
          <button
            onClick={() => switchOccasion(ALL_SAVED)}
            disabled={step !== null}
            className={`-mb-px ml-auto border-b-2 px-4 py-3 text-meta font-medium transition ${
              isAllSaved ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            ♥ All saved ({kept.length})
          </button>
        </nav>

        {isAllSaved ? (
          /* All saved gifts, grouped by occasion */
          <div className="mt-8 space-y-10">
            {kept.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-sm">
                <p className="text-muted">
                  Share {firstName}&apos;s saved gifts so family and friends don&apos;t buy the same thing.
                </p>
                <ShareButton personId={person.id} occasion={null} label={`all of ${firstName}'s saved gifts`} />
              </div>
            )}
            {kept.length === 0 && (
              <EmptyState
                icon="heart"
                text={`No saved gifts for ${firstName} yet. Tap ♡ on any gift to keep it here.`}
                action={{ label: "Find gifts", onClick: () => switchOccasion(occasions[0]) }}
              />
            )}
            {keptOccasions.map((o) => {
              const items = kept.filter((k) => k.occasion === o);
              const total = items.reduce((sum, k) => sum + (k.product.price ?? 0), 0);
              return (
                <section key={o}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-heading">{o}</h2>
                    <p className="text-meta text-muted">
                      {items.length} saved{total > 0 && ` · about $${total.toFixed(2)} total`}
                      {items.some((k) => k.bought) && ` · ${items.filter((k) => k.bought).length} bought`}
                    </p>
                  </div>
                  <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    {items.map((k) => (
                      <div key={k.id} className="flex flex-col gap-2">
                        <GiftCard product={k.product} kept onToggleKeep={() => removeKept(k.id)} />
                        <button
                          onClick={() => toggleBought(k)}
                          className={`rounded-full py-1.5 text-meta font-medium ${
                            k.bought ? "bg-brand text-white" : "border border-line bg-white text-muted hover:border-brand hover:text-brand"
                          }`}
                        >
                          {k.bought ? "✓ Bought" : "Mark as bought"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
            {/* Main column: search + results */}
            <div className="space-y-8">
              <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-subheading font-semibold">
                    {occasion} gifts for {firstName}
                  </h2>
                  {budgetDraft === null ? (
                    <p className="text-meta text-muted">
                      {currentBudget !== null && currentWrap > 0 && currentBudget - currentWrap >= 5
                        ? budgetSplit(currentBudget, currentWrap)
                        : `Budget: ${currentBudget !== null ? `up to $${currentBudget}` : "not set"}`}
                      <button
                        onClick={() => setBudgetDraft(String(person.occasion_budgets?.[occasion] ?? currentBudget ?? ""))}
                        className="ml-2 font-medium text-brand underline-offset-2 hover:underline"
                      >
                        Change
                      </button>
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveOccasionBudget();
                      }}
                      className="flex items-center gap-2 text-meta"
                    >
                      <span className="text-muted">{occasion} budget $</span>
                      <input
                        type="number"
                        min="0"
                        autoFocus
                        value={budgetDraft}
                        onChange={(e) => setBudgetDraft(e.target.value)}
                        className="w-24 rounded-lg border border-line px-2 py-1 outline-none focus:border-brand"
                      />
                      <button type="submit" className="rounded-full bg-brand px-3 py-1 font-medium text-white hover:bg-brand-dark">
                        Save
                      </button>
                      <button type="button" onClick={() => setBudgetDraft(null)} className="text-muted hover:text-ink">
                        Cancel
                      </button>
                    </form>
                  )}
                </div>
                <p className="mt-1 text-meta text-muted">
                  {active
                    ? `Showing results from ${formatDate(active.created_at)}. Search again for new ideas.`
                    : "WrapWise plans gift ideas from their interests, then searches Canadian stores."}
                </p>

                {currentTiming ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3">
                    <div className="text-meta">
                      <p className="text-ink">
                        <span className="font-semibold">{occasion}</span> is {formatDay(currentTiming.occasionDate)} (
                        {inDays(currentTiming.daysUntilOccasion)})
                      </p>
                      {currentTiming.needBy.getTime() !== currentTiming.occasionDate.getTime() && (
                        <p className="text-muted">
                          You want it by {formatDay(currentTiming.needBy)}, {inDays(currentTiming.daysLeft)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-meta font-medium ${URGENCY[currentTiming.urgency].className}`}>
                        {URGENCY[currentTiming.urgency].label}
                      </span>
                      <InfoTip label="About timing">
                        How much time is left changes the search. When it&apos;s close, WrapWise favours big Canadian
                        stores with in-store pickup and skips personalized or made-to-order gifts. Set &quot;need it
                        by&quot; days in Edit profile.
                      </InfoTip>
                      <button
                        onClick={downloadReminder}
                        className="rounded-full border border-line bg-white px-3 py-1 text-meta font-medium hover:border-brand hover:text-brand"
                      >
                        Add reminder to calendar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-meta text-muted">
                    No date set for {occasion}.{" "}
                    <button onClick={openEdit} className="font-medium text-brand hover:underline">
                      Add a date
                    </button>{" "}
                    to get reminders and time-aware picks.
                  </p>
                )}

                {/* Last-minute mode switch */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-meta">
                    <span className="font-medium">Last-minute mode</span>
                    <InfoTip label="About last-minute mode">
                      For when you need a gift fast. WrapWise favours big Canadian stores with in-store pickup or fast
                      shipping, skips made-to-order gifts, and also suggests gift cards, classes and experiences that
                      fit their interests. It turns on by itself when your need-by date is close, and you can switch it
                      on or off anytime.
                    </InfoTip>
                    <span className="block text-muted">
                      {lastMinuteChoice === null
                        ? autoLastMinute
                          ? "On automatically: the date is close."
                          : "Off. Turn it on if you need a gift fast."
                        : lastMinuteChoice
                          ? "On (your choice)."
                          : "Off (your choice)."}
                      {lastMinuteChoice !== null && (
                        <button
                          onClick={() => setLastMinuteChoice(null)}
                          className="ml-2 font-medium text-brand hover:underline"
                        >
                          Use automatic
                        </button>
                      )}
                    </span>
                  </div>
                  <button
                    role="switch"
                    aria-checked={lastMinuteOn}
                    aria-label="Last-minute mode"
                    onClick={() => setLastMinuteChoice(!lastMinuteOn)}
                    disabled={step !== null}
                    className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${
                      lastMinuteOn ? "bg-accent" : "bg-line"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                        lastMinuteOn ? "left-[1.375rem]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
                {lastMinuteOn && (
                  <p className="mt-3 flex items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-meta text-accent">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <circle cx="12" cy="13" r="8" />
                      <path d="M12 9v4l2.5 2M9 2h6" />
                    </svg>
                    <span>
                      <span className="font-semibold">Last-minute mode:</span> favouring gifts you can get in time
                    </span>
                  </p>
                )}

                {active && (
                  <div className="mt-5">
                    <p className="text-meta font-medium">
                      Try a different direction
                      <InfoTip label="About different directions">
                        Runs a new search with that twist, keeping the same profile. Your earlier results aren&apos;t
                        lost: you can reopen them from Search history.
                      </InfoTip>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {REFINES.map((r) => (
                        <button
                          key={r.label}
                          onClick={() => {
                            setRequest(r.request);
                            runSearch(r.request);
                          }}
                          disabled={step !== null}
                          className="rounded-full border border-accent/40 bg-white px-4 py-1.5 text-meta font-medium text-accent hover:border-accent hover:bg-accent/5 disabled:opacity-50"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="mt-5 block text-meta font-medium">
                  Anything specific this time? (optional)
                  <InfoTip label="About this search note">
                    A note for this search only, like &quot;something for their new apartment&quot; or &quot;no
                    clothes&quot;. For things that are always true (interests, dislikes, budget), edit the profile
                    instead so every search uses them.
                  </InfoTip>
                  <input
                    className="mt-1 w-full rounded-lg border border-line px-3 py-2 outline-none focus:border-brand"
                    placeholder='e.g. "something handmade", "more practical", "no makeup"'
                    value={request}
                    onChange={(e) => setRequest(e.target.value)}
                    disabled={step !== null}
                  />
                </label>

                <button
                  onClick={() => runSearch()}
                  disabled={step !== null}
                  className="mt-4 rounded-full bg-brand px-6 py-2.5 font-medium text-white hover:bg-brand-dark disabled:opacity-50"
                >
                  {step ? "Working on it..." : active ? "Find new ideas" : "Find gifts"}
                </button>

                {step && (
                  <div className="mt-6 flex flex-col items-center gap-4 rounded-xl bg-paper py-6 sm:flex-row sm:justify-center sm:gap-10">
                    <CartLoader size={110} />
                    <ol className="space-y-1.5 text-meta">
                      {steps.map((s, i) => (
                        <li key={s.key} className={i <= stepIndex ? "text-ink" : "text-muted/60"}>
                          <span className="mr-2 inline-block w-4 text-accent">
                            {i < stepIndex ? "✓" : i === stepIndex ? "•" : ""}
                          </span>
                          {s.label}
                          {i === stepIndex && "..."}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {error && <p className="mt-4 text-meta text-red-600">{error}</p>}

                <WrappingSettings
                  allowance={currentWrap}
                  budget={currentBudget}
                  disabled={step !== null}
                  onChange={saveWrap}
                />
              </section>

              {!active && !step && (
                <EmptyState
                  icon="search"
                  text={`No ${occasion} ideas for ${firstName} yet. WrapWise will plan ideas from their interests.`}
                  action={{ label: "Find gifts", onClick: () => runSearch(), disabled: step !== null }}
                />
              )}

              {active && (
                <>
                  {active.plan?.summary && <p className="rounded-2xl bg-brand/5 p-5 text-ink">{active.plan.summary}</p>}

                  {active.stats?.skipped && skippedNote(active.stats.skipped) && (
                    <p className="-mt-4 flex items-center gap-2 px-1 text-meta text-muted">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4 shrink-0 text-accent" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
                      </svg>
                      {skippedNote(active.stats.skipped)}
                    </p>
                  )}

                  {active.stats && (
                    <AgentPanel stats={active.stats} picks={visiblePicks.length} sets={visibleSets.length} />
                  )}

                  {(visiblePicks.length > 0 || occasionFeedback.length > 0) && (
                    <section>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="font-display text-heading underline decoration-accent decoration-4 underline-offset-8">
                          Top picks
                          <InfoTip label="How to use top picks">
                            <span className="block">♡ keeps a gift on {firstName}&apos;s saved list.</span>
                            <span className="block">More like this helps WrapWise find similar gifts.</span>
                            <span className="block">Less like this hides it and tells WrapWise why.</span>
                            <span className="block">Find new ideas runs a new search that uses all of this.</span>
                          </InfoTip>
                        </h3>
                      </div>
                      {active.intro && visiblePicks.length > 0 && <p className="mt-1 text-muted">{active.intro}</p>}
                      {visiblePicks.length === 0 && (active.picks?.length ?? 0) > 0 && (
                        <p className="mt-2 text-muted">You&apos;ve hidden these picks. Click Find new ideas for new ones based on your feedback.</p>
                      )}
                      {visiblePicks.length === 0 && (active.picks?.length ?? 0) === 0 && (
                        <p className="mt-2 text-muted">No top picks this time, but the ideas below passed review. Find new ideas tries again.</p>
                      )}
                      {visiblePicks.length > 0 && (
                        <div className="mt-4 grid gap-5 sm:grid-cols-3">
                          {visiblePicks.map((pk, i) => (
                            <GiftCard
                              key={`${pk.product.url}-${i}`}
                              product={pk.product}
                              reason={pk.reason}
                              kept={keptUrls.has(pk.product.url)}
                              liked={likedUrls.has(pk.product.url)}
                              onToggleKeep={toggleKeep}
                              onLike={toggleLike}
                              onNotForThem={notForThem}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {visibleSets.length > 0 && (
                    <section>
                      <h3 className="font-display text-heading underline decoration-accent decoration-4 underline-offset-8">
                        Gift sets
                        <InfoTip label="About gift sets">
                          2 or 3 smaller gifts that go together around one theme, with a combined price inside your
                          budget. Good when no single item feels like enough.
                        </InfoTip>
                      </h3>
                      <p className="mt-1 text-muted">Gifts that go together, each under ${active.plan?.budgetMax ?? currentBudget} total.</p>
                      <div className="mt-4 space-y-6">
                        {visibleSets.map((set, i) => (
                          <div key={`${set.theme}-${i}`} className="rounded-2xl border border-line bg-white p-5 shadow-sm">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <h4 className="text-subheading font-semibold text-accent">{set.theme}</h4>
                              <p className="font-semibold">Together ${set.total.toFixed(2)}</p>
                            </div>
                            {set.reason && <p className="mt-1 text-meta text-muted">{set.reason}</p>}
                            <div className="mt-4 grid gap-4 sm:grid-cols-3">
                              {set.items.map((p, j) => (
                                <GiftCard
                                  key={`${p.url}-${j}`}
                                  product={p}
                                  kept={keptUrls.has(p.url)}
                                  liked={likedUrls.has(p.url)}
                                  onToggleKeep={toggleKeep}
                                  onLike={toggleLike}
                                  onNotForThem={notForThem}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {visibleSets.length === 0 && active.pair && (
                    <section>
                      <h3 className="font-display text-heading">Gift pair</h3>
                      <p className="mt-1 text-muted">{active.pair.reason}</p>
                      <div className="mt-4 grid gap-5 sm:grid-cols-3">
                        {active.pair.bundle.items.map((p, i) => (
                          <GiftCard key={`${p.url}-${i}`} product={p} kept={keptUrls.has(p.url)} onToggleKeep={toggleKeep} />
                        ))}
                        <div className="flex flex-col justify-center rounded-2xl border border-line bg-white p-5">
                          <p className="text-meta text-muted">Together</p>
                          <p className="text-heading font-bold">${active.pair.bundle.total.toFixed(2)}</p>
                        </div>
                      </div>
                    </section>
                  )}

                  {moreIdeas.length > 0 && (
                    <section>
                      <h3 className="text-subheading font-semibold">More ideas</h3>
                      <div className="mt-4 grid gap-5 sm:grid-cols-3">
                        {moreIdeas.map((p, i) => (
                          <GiftCard
                            key={`${p.url}-${i}`}
                            product={p}
                            kept={keptUrls.has(p.url)}
                            liked={likedUrls.has(p.url)}
                            onToggleKeep={toggleKeep}
                            onLike={toggleLike}
                            onNotForThem={notForThem}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {visiblePicks.length === 0 && moreIdeas.length === 0 && (
                    <EmptyState
                      icon="gift"
                      text="No strong matches this time. More specific interests usually help."
                      action={{ label: "Edit interests", onClick: openEdit }}
                    />
                  )}

                  {/* Wrap ideas: a small extra, collapsed at the very bottom */}
                  {active.wraps && active.wrap_allowance ? (
                    <WrapIdeas
                      wraps={active.wraps.filter((w) => !hiddenUrls.has(w.url))}
                      allowance={active.wrap_allowance}
                    />
                  ) : null}
                </>
              )}
            </div>

            {/* Sidebar: kept gifts + history */}
            <aside className="space-y-6">
              {currentBudget !== null && (
                <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
                  <h3 className="text-subheading font-semibold">{occasion} budget</h3>
                  <p className="mt-2 text-body">
                    <span className="font-semibold text-accent">${spent.toFixed(2)}</span> of ${currentBudget} spent
                  </p>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-cream">
                    <div
                      className={`h-full rounded-full ${spent > currentBudget ? "bg-red-500" : "bg-accent"}`}
                      style={{ width: `${Math.min(100, (spent / currentBudget) * 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-meta text-muted">
                    {spent > currentBudget
                      ? `$${(spent - currentBudget).toFixed(2)} over budget`
                      : `$${(currentBudget - spent).toFixed(2)} left`}
                    . Mark saved gifts as bought to track spending.
                  </p>
                </section>
              )}

              <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-subheading font-semibold">
                    {sharedSaved ? `Saved for ${firstName}` : `Saved for ${occasion}`}
                    <InfoTip label="About saved gifts">
                      Tap ♡ on any gift to save it here. Mark it as bought to track spending against the budget, and it
                      won&apos;t be suggested again. Share the list so family and friends don&apos;t buy the same thing.
                    </InfoTip>
                  </h3>
                  {listKept.length > 0 && (
                    <ShareButton
                      personId={person.id}
                      occasion={sharedSaved ? null : occasion}
                      label={sharedSaved ? `${firstName}'s saved gifts` : `${firstName}'s ${occasion} list`}
                    />
                  )}
                </div>
                <div className="mt-2 flex items-center gap-2 text-meta text-muted">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sharedSaved}
                    aria-label="One saved list for every occasion"
                    onClick={() => setSharedSaved(!sharedSaved)}
                    className={`relative h-5 w-9 shrink-0 rounded-full transition ${sharedSaved ? "bg-brand" : "bg-line"}`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                        sharedSaved ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                  One saved list for every occasion
                  <InfoTip label="About one saved list">
                    On: gifts you save for any occasion show up in one list. Handy when occasions are close together,
                    like a birthday right before Christmas. Off: each occasion keeps its own list. Either way, everything
                    you save, like and hide for {firstName} helps every search. Budgets always stay separate per occasion.
                  </InfoTip>
                </div>
                {listKept.length === 0 ? (
                  <div className="mt-3">
                    <EmptyState
                      compact
                      icon="heart"
                      text={
                        sharedSaved
                          ? `Nothing saved for ${firstName} yet. Tap ♡ on a gift to keep it here.`
                          : `Nothing saved for ${occasion} yet. Tap ♡ on a gift to keep it here.`
                      }
                      action={active ? undefined : { label: "Find gifts", onClick: () => runSearch(), disabled: step !== null }}
                    />
                  </div>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {listKept.map((k) => (
                      <li key={k.id} className="flex items-center gap-3">
                        {k.product.image ? (
                          <img src={k.product.image} alt="" className="h-12 w-12 rounded-lg bg-white object-contain" />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-cream text-brand">
                            <GiftIcon className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 text-meta">
                          <a
                            href={k.product.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate font-medium hover:text-brand"
                          >
                            {k.product.title}
                          </a>
                          <p className="text-muted">
                            {storeName(k.product.store)}
                            {k.product.price !== null && ` · ${k.product.priceFrom ? "From " : ""}$${k.product.price.toFixed(2)}`}
                            {sharedSaved && k.occasion !== occasion && ` · ${k.occasion}`}
                          </p>
                          <button
                            onClick={() => toggleBought(k)}
                            className={`mt-1 rounded-full px-2.5 py-0.5 text-meta font-medium ${
                              k.bought ? "bg-brand text-white" : "border border-line text-muted hover:border-brand hover:text-brand"
                            }`}
                          >
                            {k.bought ? "✓ Bought" : "Mark as bought"}
                          </button>
                        </div>
                        <button
                          onClick={() => removeKept(k.id)}
                          aria-label="Remove from saved gifts"
                          className="text-muted hover:text-red-600"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-line bg-white p-5 shadow-sm">
                <h3 className="text-subheading font-semibold">
                  Search history
                  <InfoTip label="About search history">
                    Every search for this occasion is kept. Click one to see its results again without searching again.
                  </InfoTip>
                </h3>
                {occasionSearches.length === 0 ? (
                  <div className="mt-3">
                    <EmptyState compact icon="history" text={`No searches for ${occasion} yet. Past results will be listed here.`} />
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {occasionSearches.map((s) => {
                      const isActive = active?.id === s.id;
                      return (
                        <li key={s.id}>
                          <button
                            onClick={() => setActiveSearchId(s.id)}
                            className={`w-full rounded-lg px-3 py-2 text-left text-meta transition ${
                              isActive ? "bg-brand/10 text-brand" : "hover:bg-paper"
                            }`}
                          >
                            <span className="font-medium">{formatDate(s.created_at)}</span>
                            <span className="block truncate text-muted">{s.request ?? "Original search"}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        )}
        {sharing && (
          <ShareDialog
            person={person}
            occasions={occasions}
            kept={kept}
            searches={searches}
            hiddenUrls={hiddenUrls}
            onClose={() => setSharing(false)}
          />
        )}
      </main>
    </>
  );
}

// Suspense lets the page load safely while it reads the person's id from the URL
export default function PersonPage() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-6xl px-6 py-10 text-muted">Loading...</main>}>
      <PersonProfile />
    </Suspense>
  );
}
