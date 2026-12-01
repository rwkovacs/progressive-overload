export type EnemyKind = 'fatigue' | 'cramp' | 'plateau' | 'wall';

export interface MoveInput {
  x: number;
  y: number;
}

export interface Player {
  x: number;
  y: number;
  r: number;
  hp: number;
  /** Radians; direction the player last moved in. */
  facing: number;
  /** Seconds of invulnerability left after taking a hit. */
  invuln: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xp: number;
  hitFlash: number;
  alive: boolean;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  damage: number;
  pierceLeft: number;
  life: number;
  spin: number;
  alive: boolean;
  /** Enemies already hit, so a piercing plate never hits the same enemy twice. */
  hitIds: number[];
}

export interface Orb {
  x: number;
  y: number;
  value: number;
  magnet: boolean;
  alive: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alive: boolean;
}

export interface Ring {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  alive: boolean;
}
