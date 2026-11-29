export const RELATIONSHIPS = ["Partner", "Family", "Friend", "Coworker", "Other"];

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

export function occasionsFor(relationship: string): string[] {
  return OCCASIONS[relationship] ?? OCCASIONS.Other;
}

// Built-in occasions for the relationship, plus any custom ones added for this person
export function allOccasions(relationship: string, custom: string[] | null | undefined): string[] {
  const list = [...occasionsFor(relationship)];
  for (const c of custom ?? []) if (c && !list.includes(c)) list.push(c);
  return list;
}
