import { BOSS_INTERVAL } from './config';
import type { EnemyKind } from './types';

/*
 * Pacing lives here as small pure functions of elapsed time, so difficulty
 * can be tuned (and unit-tested) without touching the simulation.
 */

/** Enemies spawned per second. Ramps up steadily, capped so late game stays readable. */
export function spawnRate(t: number): number {
  return Math.min(12, 1 + t / 30);
}

/** Enemy HP multiplier: the "progressive overload" — every minute gets heavier. */
export function hpScale(t: number): number {
  return 1 + t / 150;
}

/** Enemies get a little faster too, up to +30% at fifteen minutes. */
export function speedScale(t: number): number {
  return 1 + Math.min(0.3, t / 900);
}

/** Which enemy types can spawn at time t, and how often. New types phase in over the run. */
export function enemyWeights(t: number): Array<[EnemyKind, number]> {
  const weights: Array<[EnemyKind, number]> = [['fatigue', 10]];
  if (t >= 30) weights.push(['cramp', Math.min(8, 2 + (t - 30) / 10)]);
  if (t >= 75) weights.push(['plateau', Math.min(4, 1 + (t - 75) / 40)]);
  return weights;
}

/** How many bosses should have appeared by time t. */
export function bossesDue(t: number): number {
  return Math.floor(t / BOSS_INTERVAL);
}

/** XP needed to go from `level` to `level + 1`. */
export function xpToNext(level: number): number {
  const l = Math.max(1, level) - 1;
  return Math.floor(4 + l * 4 + Math.pow(l, 1.5));
}
