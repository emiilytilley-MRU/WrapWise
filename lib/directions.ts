// The "Try a different direction" buttons and the feedback refresh button send these exact requests.
// They steer a search but keep the usual variety rules. Anything the user types is "specific".
export const FEEDBACK_REQUEST = "more like the gifts I liked, and nothing like the ones I hid";

export const DIRECTION_REQUESTS = [
  "cheaper options, well under the budget",
  "more practical, everyday-useful gifts",
  "experiences or activities instead of things",
  "handmade or small-batch gifts",
  "something unexpected they wouldn't buy for themselves",
];

// What each direction means for the agents (added to the prompts)
export const DIRECTION_RULES: Record<string, string> = {
  "cheaper options, well under the budget":
    "Cheaper: every idea should be well under the budget (roughly a third to two thirds of it), and still feel like a real, thoughtful gift, not a filler item.",
  "more practical, everyday-useful gifts":
    "More practical: things they'd use every week, tied to their interests (quality gear, tools, comfort upgrades). Still a gift worth the budget, not a small accessory.",
  "experiences or activities instead of things":
    "Experience gifts: plan experiences, classes, lessons, day passes, tickets, memberships or a gift card for an activity tied to their interests (for example a climbing day pass, a mechanical keyboard building workshop, Oilers tickets). Set isDigital to true for these. Up to 2 ideas may be a physical item that's part of an activity (like a class kit).",
  "handmade or small-batch gifts":
    "Handmade: things made by small makers or in small batches (artisan, handmade, hand-poured, small-batch), tied to their interests. Prefer small online shops over big retailers.",
  "something unexpected they wouldn't buy for themselves":
    "Surprise me: gifts they'd love but wouldn't think to buy, still clearly tied to their interests (a premium version, a fun twist, a cool niche find). No gag gifts.",
};

export function isSpecificRequest(request: unknown): boolean {
  const r = typeof request === "string" ? request.trim() : "";
  return r !== "" && r !== FEEDBACK_REQUEST && !DIRECTION_REQUESTS.includes(r);
}

export function wantsExperiences(request: unknown): boolean {
  return typeof request === "string" && /experience|activit|class|lesson|ticket|workshop/i.test(request);
}

export function wantsCheaper(request: unknown): boolean {
  return typeof request === "string" && /cheaper|under the budget|inexpensive|budget-friendly/i.test(request);
}
