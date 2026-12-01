// Season budget maths, shared by the Budget Planner agent and the Season Planner page

// Turns any set of weights into whole-dollar amounts that add up to exactly `total`,
// with everyone at or above `min`. Returns all zeros if the total is too small.
export function splitTotal(weights: number[], total: number, min: number): number[] {
  const n = weights.length;
  const spare = total - n * min;
  if (n === 0 || spare < 0) return weights.map(() => 0);
  const clean = weights.map((w) => Math.max(0, Number(w) || 0));
  const sum = clean.reduce((a, b) => a + b, 0);
  const share = sum > 0 ? clean.map((w) => w / sum) : clean.map(() => 1 / n);
  const raw = share.map((sh) => sh * spare);
  const amounts = raw.map((r) => min + Math.floor(r));
  // Hand out the leftover dollars to whoever lost the most to rounding
  let left = total - amounts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) amounts[order[k].i] += 1;
  return amounts;
}
