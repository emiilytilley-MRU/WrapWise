import { NextResponse } from "next/server";
import { askGemini } from "@/lib/gemini";

export async function POST(req: Request) {
  try {
    const person = await req.json();
    const budgetMax = person.budget ?? 50;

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
Make a gift search plan for this person.

Name: ${person.name}
Relationship: ${person.relationship}
Occasion: ${person.occasion}
Budget: up to $${budgetMax} CAD
Interests: ${person.interests ?? "not given"}
Dislikes: ${person.dislikes ?? "none"}
Direction: ${rules}

Writing rules for the summary:
- One or two friendly, natural sentences, written to the user (say "your coworker", "your partner")
- Explain the idea based on who they are and the occasion, for example: "Since John is your coworker, a polished coffee or desk gift is a great fit for Christmas."
- Never mention what was left out, excluded or avoided

Search term rules:
- Short phrases for real products that Canadian stores commonly sell
- Fit the occasion and stay within the budget

Reply with JSON only, in this exact shape:
{
  "summary": "the summary",
  "categories": ["2 to 4 gift categories"],
  "searchTerms": ["4 to 6 short product search phrases"],
  "isElectronics": true or false (true only if the best gifts are tech or gadgets)
}`;

    const plan = await askGemini(prompt);
    return NextResponse.json({ ...plan, budgetMax });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Profiler failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}