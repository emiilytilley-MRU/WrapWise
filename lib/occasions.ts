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
