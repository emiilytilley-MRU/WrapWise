import { NextResponse } from "next/server";
import { askGemini, s } from "@/lib/gemini";
import { relationshipLabel } from "@/lib/occasions";
import { splitTotal } from "@/lib/budget";

// Agent 6: Budget Planner — suggests how to split one season's total budget across people.
// One small Gemini call. No product searches. The code makes sure the split always adds up
// to the total exactly, and that everyone gets at least the minimum.

type PlanPerson = {
  id: string;
  name: string;
  relationship: string;
  relationship_detail?: string | null;
  age_range?: string | null;
  budget?: number | null; // their usual budget, as a hint
};

const MIN_GIFT = 5;

// Fallback weights if Gemini is unavailable: closer relationships get more
function weightFor(p: PlanPerson): number {
  const d = p.relationship_detail ?? "";
  if (p.relationship === "Partner") return 3;
  if (["Mom", "Dad", "Son", "Daughter"].includes(d)) return 2.5;
  if (["Grandma", "Grandpa", "Brother", "Sister", "Best friend"].includes(d)) return 2;
  if (p.relationship === "Family") return 1.6;
  if (p.relationship === "Friend") return d === "Close friend" ? 1.5 : 1.2;
  if (p.relationship === "Coworker") return d === "Manager" || d === "Client" ? 1 : 0.8;
  return 1;
}

export async function POST(req: Request) {
  try {
    const { occasion, total, people, wrap } = (await req.json()) as {
      occasion: string;
      total: number;
      people: PlanPerson[];
      wrap?: number;
    };
    const totalBudget = Math.floor(Number(total));
    const list = Array.isArray(people) ? people : [];
    if (list.length === 0) return NextResponse.json({ error: "Pick at least one person." }, { status: 400 });

    // Everyone needs enough for a gift (plus wrapping, when it's on)
    const min = MIN_GIFT + Math.max(0, Number(wrap) || 0);
    if (!(totalBudget >= min * list.length)) {
      return NextResponse.json(
        { error: `That total is too small. You need at least $${min * list.length} for ${list.length} people.` },
        { status: 400 }
      );
    }

    let weights = list.map(weightFor);
    let reasons: string[] = list.map(() => "");
    let usedAI = false;

    try {
      const prompt = `You are the Budget Planner agent for WrapWise, a Canadian gift-finding app.
Split the user's ${occasion} budget of $${totalBudget} CAD across these people.

People:
${list
  .map(
    (p, i) =>
      `${i}. ${p.name} | ${relationshipLabel(p.relationship, p.relationship_detail)} | age: ${p.age_range ?? "not given"}${
        p.budget ? ` | usual budget: $${p.budget}` : ""
      }`
  )
  .join("\n")}

Rules:
- Closer relationships usually get more: partners and parents more than friends, and friends more than coworkers
- Use usual budgets as a hint for how much the user likes to spend on each person
- Give each person a share as a whole number. The shares are proportions, the app scales them to the total
- reason: under 8 words, plain and specific (for example "Partner, so the biggest share")

Reply with JSON only, in this exact shape:
{ "split": [ { "id": 0, "share": 30, "reason": "Partner, so the biggest share" } ] }`;
      const schema = s.obj({ split: s.list(s.obj({ id: s.int(), share: s.int(), reason: s.str() })) });
      const result = await askGemini(prompt, schema);
      const split: { id: number; share: number; reason: string }[] = Array.isArray(result.split) ? result.split : [];
      const aiWeights = list.map(() => 0);
      const aiReasons = list.map(() => "");
      for (const row of split) {
        const i = Number(row.id);
        if (list[i] && Number(row.share) > 0) {
          aiWeights[i] = Number(row.share);
          aiReasons[i] = String(row.reason ?? "").slice(0, 80);
        }
      }
      // Only trust the answer if it gave everyone a share
      if (aiWeights.every((w) => w > 0)) {
        weights = aiWeights;
        reasons = aiReasons;
        usedAI = true;
      }
    } catch {
      // Gemini is busy or down: fall back to the simple relationship weights
    }

    const amounts = splitTotal(weights, totalBudget, min);
    return NextResponse.json({
      split: list.map((p, i) => ({ person_id: p.id, amount: amounts[i], reason: reasons[i] })),
      usedAI,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Budget Planner failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
