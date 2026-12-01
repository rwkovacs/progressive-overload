import { describe, expect, it } from 'vitest';
import { Pool } from '../src/core/pool';
import { createRng, pickWeighted, sampleWithoutReplacement } from '../src/core/rng';
import { SpatialHash } from '../src/core/spatialHash';
import { compact, formatTime } from '../src/core/util';

describe('createRng', () => {
  it('is deterministic for a given seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, a);
    const seqB = Array.from({ length: 20 }, b);
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    expect(createRng(1)()).not.toEqual(createRng(2)());
  });

  it('stays within [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 10_000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('pickWeighted', () => {
  it('never picks zero-weight entries', () => {
    const rng = createRng(3);
    for (let i = 0; i < 500; i++) expect(pickWeighted(rng, [['a', 1], ['b', 0]])).toBe('a');
  });

  it('roughly follows the weights', () => {
    const rng = createRng(11);
    let heavy = 0;
    for (let i = 0; i < 10_000; i++) if (pickWeighted(rng, [['heavy', 3], ['light', 1]]) === 'heavy') heavy++;
    expect(heavy / 10_000).toBeGreaterThan(0.7);
    expect(heavy / 10_000).toBeLessThan(0.8);
  });

  it('throws on an empty table', () => {
    expect(() => pickWeighted(createRng(1), [])).toThrow();
  });
});

describe('sampleWithoutReplacement', () => {
  it('returns distinct items and never more than exist', () => {
    const rng = createRng(5);
    const out = sampleWithoutReplacement(rng, [1, 2, 3, 4, 5], 3);
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
    expect(sampleWithoutReplacement(rng, [1, 2], 5)).toHaveLength(2);
  });
});

describe('SpatialHash', () => {
  it('finds nearby items and skips far ones', () => {
    const grid = new SpatialHash<{ x: number; y: number; name: string }>(100);
    const near = { x: 105, y: 95, name: 'near' };
    const far = { x: 900, y: 900, name: 'far' };
    grid.insert(near);
    grid.insert(far);
    const found = grid.query(100, 100, 50);
    expect(found).toContain(near);
    expect(found).not.toContain(far);
  });

  it('handles negative coordinates and cell boundaries', () => {
    const grid = new SpatialHash<{ x: number; y: number }>(64);
    const a = { x: -1, y: -1 };
    const b = { x: 0, y: 0 };
    grid.insert(a);
    grid.insert(b);
    expect(grid.query(0, 0, 10)).toEqual(expect.arrayContaining([a, b]));
  });

  it('clear() empties it and reuses the output array', () => {
    const grid = new SpatialHash<{ x: number; y: number }>(50);
    grid.insert({ x: 10, y: 10 });
    expect(grid.size).toBe(1);
    grid.clear();
    expect(grid.size).toBe(0);
    const out: { x: number; y: number }[] = [{ x: 0, y: 0 }];
    expect(grid.query(10, 10, 100, out)).toBe(out);
    expect(out).toHaveLength(0);
  });

  it('rejects a non-positive cell size', () => {
    expect(() => new SpatialHash(0)).toThrow();
  });
});

describe('Pool', () => {
  it('reuses released objects', () => {
    let created = 0;
    const pool = new Pool(() => ({ id: ++created }));
    const first = pool.acquire();
    pool.release(first);
    expect(pool.acquire()).toBe(first);
    expect(created).toBe(1);
  });
});

describe('compact', () => {
  it('removes dead items in place, keeps order and reports removals', () => {
    const items = [
      { id: 1, alive: true },
      { id: 2, alive: false },
      { id: 3, alive: true },
      { id: 4, alive: false },
    ];
    const ref = items;
    const removed: number[] = [];
    compact(items, (i) => removed.push(i.id));
    expect(items).toBe(ref);
    expect(items.map((i) => i.id)).toEqual([1, 3]);
    expect(removed).toEqual([2, 4]);
  });
});

describe('formatTime', () => {
  it('formats mm:ss', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65.9)).toBe('01:05');
    expect(formatTime(600)).toBe('10:00');
    expect(formatTime(-3)).toBe('00:00');
  });
});
