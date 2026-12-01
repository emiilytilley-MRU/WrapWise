import { NextResponse } from "next/server";
import { askGemini } from "@/lib/gemini";
import { relationshipLabel } from "@/lib/occasions";

export async function POST(req: Request) {
  try {
    const person = await req.json();
    const current: string[] = String(person.interests ?? "")
      .split(",")
      .map((t: string) => t.trim())
      .filter(Boolean);

    const prompt = `You help WrapWise, a Canadian gift-finding app, understand a person better.
Suggest other interests this person would probably enjoy, based on what we already know.

Name: ${person.name}
Relationship to the user: ${relationshipLabel(person.relationship, person.relationship_detail)}
Age range: ${person.age_range ?? "not given"}
Current interests: ${current.join(", ") || "none yet"}
Dislikes: ${person.dislikes ?? "none"}

Rules:
- Suggest 6 interests that are closely related to their current interests and suit their age range
- 1 to 3 words each, lowercase (for example "trail running", "skincare", "board games")
- Don't repeat their current interests and don't suggest anything connected to their dislikes
- Pick interests that lead to good gift ideas
- For each, give a short reason (under 8 words) tied to a current interest

Reply with JSON only, in this exact shape:
{ "suggestions": [ { "interest": "trail running", "because": "pairs with jogging" } ] }`;

    const result = await askGemini(prompt);
    const lower = current.map((c) => c.toLowerCase());
    const suggestions = (Array.isArray(result.suggestions) ? result.suggestions : [])
      .map((s: { interest?: string; because?: string }) => ({
        interest: String(s.interest ?? "").trim(),
        because: String(s.because ?? "").trim(),
      }))
      .filter((s: { interest: string }) => s.interest && !lower.includes(s.interest.toLowerCase()))
      .slice(0, 6);

    return NextResponse.json({ suggestions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't suggest interests";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
