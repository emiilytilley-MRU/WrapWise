import { NextResponse } from "next/server";
import { askGemini } from "@/lib/gemini";
import { CATEGORY_KEYS } from "@/lib/stores";

type Idea = {
  interest: string;
  idea: string;
  searchTerms: string[];
  storeCategories: string[];
  isElectronics: boolean;
  mustInclude: string[];
};

export async function POST(req: Request) {
  try {
    const person = await req.json();
    const budgetMax = person.budget ?? 50;
    const request: string = (person.request ?? "").trim();
    const avoid: string[] = Array.isArray(person.avoid) ? person.avoid.slice(0, 15) : [];
    const feedback = (Array.isArray(person.feedback) ? person.feedback : []) as { title: string; reason: string }[];

    // Conditional: time left until the need-by date changes the kind of gifts to plan
    const timing = person.timing as { daysLeft: number; urgency: string; needBy: string } | null;
    let timeRule = "";
    if (timing && (timing.urgency === "rush" || timing.urgency === "late")) {
      timeRule = `Time: the user needs this gift by ${timing.needBy}, only ${Math.max(0, timing.daysLeft)} days away. Plan gifts that are easy to get quickly in Canada, like things big retailers keep in stock for in-store pickup (Canadian Tire, Indigo, Best Buy, SportChek, Shoppers Drug Mart). Don't suggest personalized, custom-made or made-to-order gifts.`;
    } else if (timing && timing.urgency === "soon") {
      timeRule = `Time: the user needs this gift by ${timing.needBy}, about ${timing.daysLeft} days away. Avoid personalized, custom-made or made-to-order gifts.`;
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

    const prompt = `You are the Profiler agent for WrapWise, a Canadian gift-finding app.
Plan specific gift ideas for this person.

Name: ${person.name}
Relationship: ${person.relationship}
Age range: ${person.age_range ?? "not given"}
Gender: ${person.gender ?? "not given"}
Occasion: ${person.occasion}
Budget: up to $${budgetMax} CAD
Interests: ${person.interests ?? "not given"}
Dislikes: ${person.dislikes ?? "none"}
Direction: ${rules}
${timeRule}
${request ? `What the user wants this time: ${request}` : ""}
${avoid.length ? `Already suggested or bought before (suggest different things): ${avoid.join("; ")}` : ""}
${feedback.length ? `Gifts the user said were NOT right for them, and why (learn from these): ${feedback.slice(-10).map((f) => `${f.title} (${f.reason})`).join("; ")}` : ""}

Gift idea rules:
- Give 1 or 2 gift ideas for EACH interest that fits the direction (4 to 6 ideas total)
- Each idea is a specific, giftable product someone would be excited to unwrap, clearly tied to the interest. Good: "NHL team toque", "running belt for phone and keys", "lip gloss trio". Bad: "headband", "water bottle", "hockey puck", "socks"
- Make every idea suit their age range and gender (if given). Clothing, shoes and accessories must be the right style for them
- Skip any interest that doesn't fit the direction (for a coworker, skip beauty and clothing)
- searchTerms: 2 to 4 simple words stores use in product names (for example "toque", "beanie", "running belt", "lip gloss"). No brand names, no adjectives like "luxury"
- storeCategories: 1 or 2 ONLY from this list: ${CATEGORY_KEYS.join(", ")}
- isElectronics: true only if the idea is a tech gadget or tech accessory
- mustInclude: words where at least one MUST appear in a product's name for it to truly belong to this interest. For themed ideas, list the theme words (hockey idea: ["hockey", "nhl", "puck", "rink"]). Use [] only when the product type itself already matches the interest (lip gloss for makeup, running belt for jogging)

Writing rules for the summary:
- One or two friendly, natural sentences, written to the user (say "your coworker", "your friend")
- Explain the direction based on who they are and the occasion, for example: "Since John is your coworker, a polished coffee or desk gift is a great fit for Christmas."
- Never mention what was left out, excluded or avoided

Reply with JSON only, in this exact shape:
{
  "summary": "the summary",
  "ideas": [
    { "interest": "hockey", "idea": "NHL team toque", "searchTerms": ["toque", "beanie"], "storeCategories": ["sports", "fashion"], "isElectronics": false, "mustInclude": ["hockey", "nhl"] }
  ]
}`;

    const result = await askGemini(prompt);
    const validCategories = CATEGORY_KEYS as readonly string[];

    const ideas: Idea[] = (Array.isArray(result.ideas) ? result.ideas : [])
      .map((i: Partial<Idea>) => ({
        interest: String(i.interest ?? ""),
        idea: String(i.idea ?? ""),
        searchTerms: Array.isArray(i.searchTerms) ? i.searchTerms.map(String) : [],
        storeCategories: (Array.isArray(i.storeCategories) ? i.storeCategories : []).filter((c) =>
          validCategories.includes(c)
        ),
        isElectronics: Boolean(i.isElectronics),
        mustInclude: Array.isArray(i.mustInclude) ? i.mustInclude.map((w) => String(w).toLowerCase()) : [],
      }))
      .filter((i: Idea) => i.idea && i.searchTerms.length > 0)
      .slice(0, 6);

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
