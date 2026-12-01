import { describe, expect, it } from 'vitest';
import { BOSS_INTERVAL } from '../src/config';
import { createRng } from '../src/core/rng';
import { bossesDue, enemyWeights, hpScale, spawnRate, xpToNext } from '../src/director';
import { BASE_STATS, rollChoices, slamStats, UPGRADES, type Stats } from '../src/upgrades';

describe('director', () => {
  it('ramps spawn rate up and caps it', () => {
    expect(spawnRate(60)).toBeGreaterThan(spawnRate(0));
    expect(spawnRate(10_000)).toBe(12);
  });

  it('makes enemies tougher over time', () => {
    expect(hpScale(0)).toBe(1);
    expect(hpScale(150)).toBeCloseTo(2);
  });

  it('phases new enemy types in', () => {
    const kinds = (t: number) => enemyWeights(t).map(([k]) => k);
    expect(kinds(0)).toEqual(['fatigue']);
    expect(kinds(30)).toContain('cramp');
    expect(kinds(74)).not.toContain('plateau');
    expect(kinds(75)).toContain('plateau');
  });

  it('schedules a boss every interval', () => {
    expect(bossesDue(BOSS_INTERVAL - 0.01)).toBe(0);
    expect(bossesDue(BOSS_INTERVAL)).toBe(1);
    expect(bossesDue(BOSS_INTERVAL * 3 + 5)).toBe(3);
  });

  it('needs strictly more XP for every level', () => {
    for (let level = 1; level < 50; level++) expect(xpToNext(level + 1)).toBeGreaterThan(xpToNext(level));
    expect(xpToNext(1)).toBe(4);
  });
});

describe('upgrades', () => {
  const fresh = (): Stats => ({ ...BASE_STATS });

  it('have unique ids', () => {
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
  });

  it('each change at least one stat', () => {
    for (const u of UPGRADES) {
      const stats = fresh();
      u.apply({ stats, heal: () => {} });
      expect(stats, u.id).not.toEqual(BASE_STATS);
    }
  });

  it('never offers a maxed-out upgrade', () => {
    const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, u.maxLevel]));
    levels['cardio-day'] = 0;
    const rng = createRng(9);
    for (let i = 0; i < 50; i++) {
      expect(rollChoices(rng, levels, 3).map((u) => u.id)).toEqual(['cardio-day']);
    }
  });

  it('offers three distinct choices when plenty are available', () => {
    const choices = rollChoices(createRng(4), {}, 3);
    expect(choices).toHaveLength(3);
    expect(new Set(choices).size).toBe(3);
  });

  it('heals on Deload Week', () => {
    const stats = fresh();
    let healed = 0;
    UPGRADES.find((u) => u.id === 'deload-week')!.apply({ stats, heal: (n) => (healed += n) });
    expect(stats.maxHp).toBe(125);
    expect(healed).toBeCloseTo(62.5);
  });

  it('makes Ground Slam stronger per level', () => {
    const one = slamStats(1);
    const four = slamStats(4);
    expect(four.radius).toBeGreaterThan(one.radius);
    expect(four.damage).toBeGreaterThan(one.damage);
    expect(four.cooldown).toBeLessThan(one.cooldown);
  });
});
