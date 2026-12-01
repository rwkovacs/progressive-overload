import type { EnemyKind } from './types';

/** Side length of the square arena, in world units (pixels at 1x zoom). */
export const WORLD_SIZE = 2400;

/** Fixed simulation step: the game always updates at 60 Hz regardless of frame rate. */
export const STEP = 1 / 60;

export const PLAYER_RADIUS = 16;
export const INVULN_TIME = 0.7;

export const PROJECTILE_RADIUS = 8;
export const PROJECTILE_LIFE = 1.4;
export const TARGET_RANGE = 650;

export const MAX_ENEMIES = 450;
export const MAX_ORBS = 400;
export const MAX_PARTICLES = 700;

/** A boss ("The Wall") arrives every this many seconds. */
export const BOSS_INTERVAL = 120;

export interface EnemyDef {
  name: string;
  r: number;
  hp: number;
  speed: number;
  damage: number;
  xp: number;
  color: string;
}

export const ENEMY_DEFS: Readonly<Record<EnemyKind, EnemyDef>> = {
  fatigue: { name: 'Fatigue', r: 14, hp: 18, speed: 72, damage: 8, xp: 1, color: '#7c5cff' },
  cramp: { name: 'Cramp', r: 9, hp: 8, speed: 125, damage: 6, xp: 1, color: '#ff5c8a' },
  plateau: { name: 'Plateau', r: 26, hp: 95, speed: 44, damage: 20, xp: 5, color: '#3fb8a8' },
  wall: { name: 'The Wall', r: 48, hp: 1100, speed: 58, damage: 30, xp: 40, color: '#e8b33f' },
};

/** Largest enemy radius; collision queries pad by this so no overlap is missed. */
export const MAX_ENEMY_RADIUS = Math.max(...Object.values(ENEMY_DEFS).map((d) => d.r));
