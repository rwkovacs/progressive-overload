/** A function returning a float in [0, 1). */
export type Rng = () => number;

/**
 * Seeded PRNG (mulberry32). Every gameplay roll goes through one of these,
 * so a run is fully reproducible from its seed — handy for tests and bug repros.
 */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}

/** Picks an entry with probability proportional to its weight. */
export function pickWeighted<T>(rng: Rng, entries: ReadonlyArray<readonly [T, number]>): T {
  if (entries.length === 0) throw new Error('pickWeighted needs at least one entry');
  let total = 0;
  for (const [, w] of entries) total += Math.max(0, w);
  let roll = rng() * total;
  for (const [value, w] of entries) {
    roll -= Math.max(0, w);
    if (roll < 0) return value;
  }
  return entries[entries.length - 1]![0];
}

/** Up to `count` distinct items, in random order. */
export function sampleWithoutReplacement<T>(rng: Rng, items: readonly T[], count: number): T[] {
  const pool = items.slice();
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const i = Math.floor(rng() * pool.length);
    out.push(pool.splice(i, 1)[0]!);
  }
  return out;
}
