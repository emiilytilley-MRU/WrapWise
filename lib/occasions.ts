export const RELATIONSHIPS = ["Partner", "Family", "Friend", "Coworker", "Other"];

// The specific relationship inside each category (optional; older people don't have one)
export const RELATIONSHIP_DETAILS: Record<string, string[]> = {
  Partner: ["Girlfriend", "Boyfriend", "Partner", "Wife", "Husband", "Fiancé(e)"],
  Family: [
    "Mom", "Dad", "Brother", "Sister", "Grandma", "Grandpa", "Aunt", "Uncle", "Cousin",
    "Son", "Daughter", "Niece", "Nephew", "In-law", "Other family",
  ],
  Friend: ["Best friend", "Close friend", "Friend", "Roommate"],
  Coworker: ["Manager", "Teammate", "Direct report", "Client"],
  Other: ["Teacher", "Neighbour", "Mentor", "Other"],
};

export function detailsFor(relationship: string): string[] {
  return RELATIONSHIP_DETAILS[relationship] ?? [];
}

// "Family · Brother", or just "Family" when no detail is set
export function relationshipLabel(relationship: string, detail?: string | null): string {
  return detail && detail !== relationship ? `${relationship} · ${detail}` : relationship;
}

// Conditional: a short hint for the agents so gifts fit the specific relationship
const DETAIL_HINTS: Record<string, string> = {
  Mom: "They're the user's mom: warm, thoughtful gifts that show appreciation, or a quality upgrade to something she uses every day.",
  Dad: "They're the user's dad: practical, good-quality gifts, or something that makes a hobby more enjoyable.",
  Grandma: "They're the user's grandma: comforting, sentimental or easy-to-enjoy gifts. Nothing complicated to set up.",
  Grandpa: "They're the user's grandpa: comforting, practical or nostalgic gifts. Nothing complicated to set up.",
  Brother: "They're the user's brother: fun, casual gifts tied to his hobbies.",
  Sister: "They're the user's sister: fun, personal gifts tied to her hobbies.",
  Son: "They're the user's son: fun gifts tied to his interests that suit his age.",
  Daughter: "They're the user's daughter: fun gifts tied to her interests that suit her age.",
  Niece: "They're the user's niece: fun gifts that suit her age.",
  Nephew: "They're the user's nephew: fun gifts that suit his age.",
  Aunt: "They're the user's aunt: warm, thoughtful gifts, not too personal.",
  Uncle: "They're the user's uncle: friendly, practical or hobby gifts, not too personal.",
  Cousin: "They're the user's cousin: casual, fun gifts tied to their interests.",
  "In-law": "They're the user's in-law: polished, thoughtful gifts that are safe and not too personal.",
  Girlfriend: "She's the user's girlfriend: personal, thoughtful or romantic gifts.",
  Boyfriend: "He's the user's boyfriend: personal, thoughtful or romantic gifts.",
  Wife: "She's the user's wife: personal, meaningful or romantic gifts.",
  Husband: "He's the user's husband: personal, meaningful or romantic gifts.",
  "Fiancé(e)": "They're the user's fiancé(e): personal, meaningful or romantic gifts.",
  "Best friend": "They're the user's best friend: personal, fun gifts that show you know them well.",
  "Close friend": "They're a close friend: personal, fun gifts tied to their interests.",
  Roommate: "They're the user's roommate: fun or useful gifts for everyday life at home.",
  Manager: "They're the user's manager: polished, modest gifts. Keep it professional and not too personal or expensive-looking.",
  Teammate: "They're a teammate at work: friendly, useful gifts for the workday like coffee, treats or desk items.",
  "Direct report": "They report to the user: appreciative, professional gifts like treats, coffee or desk upgrades.",
  Client: "They're a client: polished, professional gifts like gourmet treats or quality desk items.",
  Teacher: "They're a teacher: a thank-you gift like treats, coffee, stationery or something for the classroom or desk.",
  Neighbour: "They're a neighbour: small, friendly gifts like treats, plants or something for the home.",
  Mentor: "They're a mentor: thoughtful, professional thank-you gifts.",
};

export function detailHint(detail?: string | null): string {
  return detail ? DETAIL_HINTS[detail] ?? "" : "";
}

export const GENDERS = ["Woman", "Man", "Non-binary"];

export const AGE_RANGES = ["Under 13", "13–19", "20s", "30s", "40s", "50s", "60+"];

// Occasion choices change based on the relationship
export const OCCASIONS: Record<string, string[]> = {
  Partner: ["Birthday", "Christmas", "Valentine's Day", "Anniversary", "Just because"],
  Family: ["Birthday", "Christmas", "Mother's Day", "Father's Day", "Graduation", "Just because"],
  Friend: ["Birthday", "Christmas", "Graduation", "Just because"],
  Coworker: ["Christmas", "Birthday", "Thank you", "Farewell"],
  Other: ["Birthday", "Christmas", "Thank you", "Just because"],
};

// Conditional: Mother's Day and Father's Day only for the people they're about.
// With no detail set (older people), both stay so nothing disappears.
const ONLY_FOR: Record<string, string[]> = {
  "Mother's Day": ["Mom", "Grandma", "In-law"],
  "Father's Day": ["Dad", "Grandpa", "In-law"],
};

export function occasionsFor(relationship: string, detail?: string | null): string[] {
  const list = OCCASIONS[relationship] ?? OCCASIONS.Other;
  if (!detail) return list;
  return list.filter((o) => !ONLY_FOR[o] || ONLY_FOR[o].includes(detail));
}

// Built-in occasions for the relationship, plus any custom ones added for this person
export function allOccasions(
  relationship: string,
  custom: string[] | null | undefined,
  detail?: string | null
): string[] {
  const list = [...occasionsFor(relationship, detail)];
  for (const c of custom ?? []) if (c && !list.includes(c)) list.push(c);
  return list;
}
