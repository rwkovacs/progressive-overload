import { sampleWithoutReplacement, type Rng } from './core/rng';

export interface Stats {
  damage: number;
  /** Seconds between throws. */
  fireCooldown: number;
  projectiles: number;
  projectileSpeed: number;
  pierce: number;
  moveSpeed: number;
  pickupRadius: number;
  maxHp: number;
  /** HP per second. */
  regen: number;
  slamLevel: number;
}

export const BASE_STATS: Readonly<Stats> = Object.freeze({
  damage: 12,
  fireCooldown: 0.45,
  projectiles: 1,
  projectileSpeed: 520,
  pierce: 0,
  moveSpeed: 210,
  pickupRadius: 120,
  maxHp: 100,
  regen: 0,
  slamLevel: 0,
});

export interface UpgradeContext {
  stats: Stats;
  heal(amount: number): void;
}

export interface Upgrade {
  id: string;
  name: string;
  maxLevel: number;
  /** Card text for the level about to be taken. */
  describe(nextLevel: number): string;
  apply(ctx: UpgradeContext): void;
}

export const UPGRADES: readonly Upgrade[] = [
  {
    id: 'heavier-plates',
    name: 'Heavier Plates',
    maxLevel: 5,
    describe: () => '+25% plate damage',
    apply: ({ stats }) => { stats.damage *= 1.25; },
  },
  {
    id: 'faster-reps',
    name: 'Faster Reps',
    maxLevel: 5,
    describe: () => 'Throw plates 15% faster',
    apply: ({ stats }) => { stats.fireCooldown *= 0.85; },
  },
  {
    id: 'extra-plate',
    name: 'Extra Plate',
    maxLevel: 4,
    describe: () => '+1 plate per throw',
    apply: ({ stats }) => { stats.projectiles += 1; },
  },
  {
    id: 'drop-set',
    name: 'Drop Set',
    maxLevel: 3,
    describe: () => 'Plates pierce one more enemy',
    apply: ({ stats }) => { stats.pierce += 1; },
  },
  {
    id: 'explosive-reps',
    name: 'Explosive Reps',
    maxLevel: 3,
    describe: () => '+20% plate speed',
    apply: ({ stats }) => { stats.projectileSpeed *= 1.2; },
  },
  {
    id: 'cardio-day',
    name: 'Cardio Day',
    maxLevel: 4,
    describe: () => '+12% move speed',
    apply: ({ stats }) => { stats.moveSpeed *= 1.12; },
  },
  {
    id: 'protein-shake',
    name: 'Protein Shake',
    maxLevel: 3,
    describe: () => '+40% pickup radius',
    apply: ({ stats }) => { stats.pickupRadius *= 1.4; },
  },
  {
    id: 'deload-week',
    name: 'Deload Week',
    maxLevel: 4,
    describe: () => '+25 max HP and heal half',
    apply: ({ stats, heal }) => {
      stats.maxHp += 25;
      heal(stats.maxHp * 0.5);
    },
  },
  {
    id: 'rest-day',
    name: 'Rest Day',
    maxLevel: 3,
    describe: () => 'Regenerate +1 HP per second',
    apply: ({ stats }) => { stats.regen += 1; },
  },
  {
    id: 'ground-slam',
    name: 'Ground Slam',
    maxLevel: 4,
    describe: (next) => (next === 1 ? 'Slam the floor every few seconds, knocking enemies back' : 'Bigger, harder, more frequent slams'),
    apply: ({ stats }) => { stats.slamLevel += 1; },
  },
];

/** Offer up to `count` distinct upgrades that aren't maxed out. */
export function rollChoices(rng: Rng, levels: Readonly<Record<string, number>>, count = 3): Upgrade[] {
  const available = UPGRADES.filter((u) => (levels[u.id] ?? 0) < u.maxLevel);
  return sampleWithoutReplacement(rng, available, count);
}

export function slamStats(level: number): { cooldown: number; radius: number; damage: number } {
  return {
    cooldown: Math.max(1.6, 4 - 0.6 * (level - 1)),
    radius: 110 + 30 * level,
    damage: 18 + 14 * level,
  };
}
