// One short, practical tip about a person's interests, so searches find more good gifts.
// Returns null when the interests already look good.

// Broad words that match lots of weak products (and get filtered out in review)
const VAGUE = new Set([
  "sports", "sport", "music", "fashion", "clothes", "clothing", "food", "books", "reading", "tech", "technology",
  "games", "gaming", "art", "travel", "movies", "tv", "outdoors", "beauty", "shopping", "cooking", "fitness",
  "hobbies", "stuff", "anything", "everything", "gifts", "fun", "home", "self care", "self-care",
]);

// Interests with only a few Canadian stores behind them
const FEW_STORES = /\b(dogs?|cats?|pets?|puppy|kitten|painting|drawing|sketching|plants?|gardening|houseplants?)\b/i;

export function interestTip(interests: string[]): string | null {
  const list = interests.map((i) => i.trim().toLowerCase()).filter(Boolean);
  if (list.length === 0) return null; // the "+ Add interests" link already covers this
  if (list.length === 1) return "Add 2 or 3 more interests so each search has more to work with.";
  const vague = list.filter((i) => VAGUE.has(i));
  if (vague.length > 0) {
    return `"${vague[0]}" is broad. Something specific like "trail running" or "Edmonton Oilers" finds better gifts.`;
  }
  if (list.length > 8) {
    return "Each search plans 4 to 6 ideas, so only some interests get used. Keep the 3 to 6 that matter most.";
  }
  const thin = list.find((i) => FEW_STORES.test(i));
  if (thin && list.length <= 3) {
    return `Fewer stores carry gifts for "${thin}". Adding another interest or a wish gives more options.`;
  }
  return null;
}
