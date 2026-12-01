import { NextResponse } from "next/server";
import { askGemini, s } from "@/lib/gemini";
import { relationshipLabel } from "@/lib/occasions";

// Agent 5: Wrap Stylist — one wrap idea per top pick, always within the wrap allowance.
// Only runs when "Include wrapping" is on, and its ideas are saved with the search.

type Pick = { title: string; url: string; store?: string; price?: number | null };
type RawIdea = {
  id: number;
  style: string;
  supplies: { item: string; price: number }[];
  steps: string[];
  minutes: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

export async function POST(req: Request) {
  try {
    const { person, picks, allowance, lastMinute } = (await req.json()) as {
      person: Record<string, unknown>;
      picks: Pick[];
      allowance: number;
      lastMinute?: boolean;
    };
    const limit = Number(allowance);
    if (!Array.isArray(picks) || picks.length === 0 || !(limit > 0)) return NextResponse.json({ wraps: [] });

    const list = picks
      .slice(0, 3)
      .map((p, i) => `${i}. ${p.title}${p.store ? ` (${p.store})` : ""}`)
      .join("\n");

    const prompt = `You are the Wrap Stylist agent for WrapWise, a Canadian gift-finding app.
Suggest one gift-wrap idea for each gift below, for this person.

Name: ${person.name}
Relationship: ${relationshipLabel(String(person.relationship ?? ""), person.relationship_detail as string | null)}
Occasion: ${person.occasion}
Interests: ${person.interests ?? "not given"}
Wrap budget: up to $${limit} CAD per gift, for supplies only

Gifts:
${list}

Rules:
- Each wrap fits the gift's size and shape (based on its name), the person's style or interests, and the occasion
- style: a short name, 2 to 4 words (for example "Kraft and pine sprig", "Ski-map wrap")
- supplies: 3 or 4 items you can buy at Canadian stores like Dollarama, Michaels, Staples or a grocery store, each with an estimated price in CAD. The supplies together must cost $${limit} or less
- steps: 2 or 3 short steps, under 15 words each
- minutes: rough time needed
${lastMinute ? "- The user is short on time: keep every wrap quick and easy (10 minutes or less), with supplies from any drugstore or dollar store" : ""}
- Plain, friendly language. No "perfect" or "ultimate"

Reply with JSON only, in this exact shape:
{ "wraps": [ { "id": 0, "style": "Kraft and pine sprig", "supplies": [ { "item": "Kraft paper roll", "price": 4 } ], "steps": ["Wrap in kraft paper"], "minutes": 10 } ] }`;

    const schema = s.obj({
      wraps: s.list(
        s.obj({
          id: s.int(),
          style: s.str(),
          supplies: s.list(s.obj({ item: s.str(), price: s.int() }), 4),
          steps: s.list(s.str(), 3),
          minutes: s.int(),
        }),
        3
      ),
    });
    const result = await askGemini(prompt, schema);
    const raw: RawIdea[] = Array.isArray(result.wraps) ? result.wraps : [];

    const wraps = raw
      .filter((w) => picks[Number(w.id)])
      .map((w) => {
        const pick = picks[Number(w.id)];
        // Keep the total within the allowance: drop the priciest extras until it fits
        const supplies = (Array.isArray(w.supplies) ? w.supplies : [])
          .map((x) => ({ item: String(x.item ?? "").trim(), price: Math.max(0, Number(x.price) || 0) }))
          .filter((x) => x.item)
          .slice(0, 4);
        while (supplies.length > 1 && supplies.reduce((sum, x) => sum + x.price, 0) > limit) {
          const priciest = supplies.reduce((a, b, i) => (b.price > supplies[a].price ? i : a), 0);
          supplies.splice(priciest, 1);
        }
        const total = round(supplies.reduce((sum, x) => sum + x.price, 0));
        return {
          url: pick.url,
          title: pick.title,
          style: String(w.style ?? "Simple wrap"),
          supplies,
          steps: (Array.isArray(w.steps) ? w.steps : []).map(String).slice(0, 3),
          minutes: Math.max(1, Math.round(Number(w.minutes) || 10)),
          total,
        };
      })
      .filter((w) => w.total <= limit && w.supplies.length > 0);

    return NextResponse.json({ wraps });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Wrap Stylist failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
