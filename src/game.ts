import {
  ENEMY_DEFS,
  INVULN_TIME,
  MAX_ENEMIES,
  MAX_ENEMY_RADIUS,
  MAX_ORBS,
  MAX_PARTICLES,
  PLAYER_RADIUS,
  PROJECTILE_LIFE,
  PROJECTILE_RADIUS,
  TARGET_RANGE,
  WORLD_SIZE,
} from './config';
import { Pool } from './core/pool';
import { createRng, pickWeighted, range, type Rng } from './core/rng';
import { SpatialHash } from './core/spatialHash';
import { clamp, compact, dist2 } from './core/util';
import { bossesDue, enemyWeights, hpScale, spawnRate, speedScale, xpToNext } from './director';
import type { Enemy, EnemyKind, MoveInput, Orb, Particle, Player, Projectile, Ring } from './types';
import { BASE_STATS, rollChoices, slamStats, type Stats, type Upgrade } from './upgrades';

export type Phase = 'title' | 'playing' | 'levelup' | 'paused' | 'gameover';

export type SfxName = 'shoot' | 'hit' | 'pop' | 'pickup' | 'hurt' | 'levelup' | 'boss' | 'slam' | 'gameover';

/** The simulation talks to the outside world (UI, audio) only through these callbacks. */
export interface GameEvents {
  levelUp(choices: readonly Upgrade[]): void;
  gameOver(): void;
  sfx(name: SfxName): void;
}

const NO_EVENTS: GameEvents = { levelUp() {}, gameOver() {}, sfx() {} };

/**
 * All gameplay state and rules. No DOM, no canvas, no clock: it advances only
 * when `update(dt, input)` is called, which keeps it deterministic and testable.
 */
export class Game {
  phase: Phase = 'title';
  time = 0;
  kills = 0;
  level = 1;
  xp = 0;
  shake = 0;
  stats: Stats = { ...BASE_STATS };
  upgradeLevels: Record<string, number> = {};
  choices: Upgrade[] = [];

  readonly player: Player = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, r: PLAYER_RADIUS, hp: BASE_STATS.maxHp, facing: 0, invuln: 0 };
  readonly enemies: Enemy[] = [];
  readonly projectiles: Projectile[] = [];
  readonly orbs: Orb[] = [];
  readonly particles: Particle[] = [];
  readonly rings: Ring[] = [];

  /** Viewport size in world units; enemies spawn just outside it. */
  viewWidth = 1280;
  viewHeight = 720;

  private rng: Rng = createRng(1);
  private readonly grid = new SpatialHash<Enemy>(96);
  private readonly nearby: Enemy[] = [];
  private readonly projectilePool = new Pool<Projectile>(() => ({
    x: 0, y: 0, vx: 0, vy: 0, r: PROJECTILE_RADIUS, damage: 0, pierceLeft: 0, life: 0, spin: 0, alive: false, hitIds: [],
  }));
  private readonly particlePool = new Pool<Particle>(() => ({
    x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', alive: false,
  }));
  private spawnBudget = 0;
  private fireTimer = 0;
  private slamTimer = 0;
  private bossesSpawned = 0;
  private pendingLevelUps = 0;
  private nextId = 1;

  constructor(private readonly events: GameEvents = NO_EVENTS) {}

  start(seed: number = Date.now()): void {
    this.reset(seed);
    this.phase = 'playing';
  }

  reset(seed: number): void {
    this.rng = createRng(seed);
    this.time = 0;
    this.kills = 0;
    this.level = 1;
    this.xp = 0;
    this.shake = 0;
    this.stats = { ...BASE_STATS };
    this.upgradeLevels = {};
    this.choices = [];
    Object.assign(this.player, { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, hp: BASE_STATS.maxHp, facing: 0, invuln: 0 });
    for (const p of this.projectiles) this.projectilePool.release(p);
    for (const p of this.particles) this.particlePool.release(p);
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.orbs.length = 0;
    this.particles.length = 0;
    this.rings.length = 0;
    this.spawnBudget = 0;
    this.fireTimer = 0.3;
    this.slamTimer = 0;
    this.bossesSpawned = 0;
    this.pendingLevelUps = 0;
    this.nextId = 1;
  }

  get xpNeeded(): number {
    return xpToNext(this.level);
  }

  get boss(): Enemy | undefined {
    return this.enemies.find((e) => e.kind === 'wall' && e.alive);
  }

  togglePause(): void {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  chooseUpgrade(index: number): void {
    if (this.phase !== 'levelup') return;
    const choice = this.choices[index];
    if (!choice) return;
    choice.apply({ stats: this.stats, heal: (n) => this.heal(n) });
    this.upgradeLevels[choice.id] = (this.upgradeLevels[choice.id] ?? 0) + 1;
    this.pendingLevelUps -= 1;
    this.choices = [];
    this.phase = 'playing';
    if (this.pendingLevelUps > 0) this.openLevelUp();
  }

  update(dt: number, move: MoveInput): void {
    if (this.phase !== 'playing') return;
    this.time += dt;

    this.updatePlayer(dt, move);
    this.spawn(dt);
    this.rebuildGrid();
    this.updateEnemies(dt);
    this.fire(dt);
    this.slam(dt);
    this.updateProjectiles(dt);
    this.checkContact();
    this.updateOrbs(dt);
    this.updateParticles(dt);
    this.updateRings(dt);

    compact(this.enemies);
    compact(this.projectiles, (p) => this.projectilePool.release(p));
    compact(this.orbs);
    this.shake = Math.max(0, this.shake - dt * 30);

    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this.phase = 'gameover';
      this.events.sfx('gameover');
      this.events.gameOver();
      return;
    }
    if (this.pendingLevelUps > 0) this.openLevelUp();
  }

  // ---------------------------------------------------------------------------

  private heal(amount: number): void {
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp + amount);
  }

  private updatePlayer(dt: number, move: MoveInput): void {
    const p = this.player;
    let mx = move.x;
    let my = move.y;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    p.x = clamp(p.x + mx * this.stats.moveSpeed * dt, p.r, WORLD_SIZE - p.r);
    p.y = clamp(p.y + my * this.stats.moveSpeed * dt, p.r, WORLD_SIZE - p.r);
    if (len > 0.1) p.facing = Math.atan2(my, mx);
    p.invuln = Math.max(0, p.invuln - dt);
    if (this.stats.regen > 0) this.heal(this.stats.regen * dt);
  }

  private spawn(dt: number): void {
    this.spawnBudget += spawnRate(this.time) * dt;
    const weights = enemyWeights(this.time);
    while (this.spawnBudget >= 1) {
      this.spawnBudget -= 1;
      if (this.enemies.length >= MAX_ENEMIES) {
        this.spawnBudget = 0;
        break;
      }
      this.spawnEnemy(pickWeighted(this.rng, weights));
    }
    while (this.bossesSpawned < bossesDue(this.time)) {
      this.bossesSpawned += 1;
      this.spawnEnemy('wall');
      this.shake = Math.max(this.shake, 12);
      this.events.sfx('boss');
    }
  }

  private spawnEnemy(kind: EnemyKind): void {
    const def = ENEMY_DEFS[kind];
    const p = this.player;
    const angle = this.rng() * Math.PI * 2;
    const dist = Math.hypot(this.viewWidth, this.viewHeight) / 2 + 60 + this.rng() * 120;
    let x = p.x + Math.cos(angle) * dist;
    let y = p.y + Math.sin(angle) * dist;
    // Off the edge of the arena? Mirror to the other side of the player instead.
    if (x < def.r || x > WORLD_SIZE - def.r) x = p.x - Math.cos(angle) * dist;
    if (y < def.r || y > WORLD_SIZE - def.r) y = p.y - Math.sin(angle) * dist;
    x = clamp(x, def.r, WORLD_SIZE - def.r);
    y = clamp(y, def.r, WORLD_SIZE - def.r);

    const bossBonus = kind === 'wall' ? 1 + (this.bossesSpawned - 1) * 0.5 : 1;
    const hp = def.hp * hpScale(this.time) * bossBonus;
    this.enemies.push({
      id: this.nextId++,
      kind,
      x,
      y,
      r: def.r,
      hp,
      maxHp: hp,
      speed: def.speed * speedScale(this.time) * range(this.rng, 0.9, 1.1),
      damage: def.damage,
      xp: def.xp,
      hitFlash: 0,
      alive: true,
    });
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (const e of this.enemies) if (e.alive) this.grid.insert(e);
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.speed * dt;
      e.y += (dy / d) * e.speed * dt;

      // Soft separation so crowds flow around each other instead of stacking.
      for (const o of this.grid.query(e.x, e.y, e.r + MAX_ENEMY_RADIUS, this.nearby)) {
        if (o === e || !o.alive) continue;
        const ox = e.x - o.x;
        const oy = e.y - o.y;
        const min = e.r + o.r;
        const od2 = ox * ox + oy * oy;
        if (od2 > 0 && od2 < min * min) {
          const od = Math.sqrt(od2);
          const push = (min - od) * 0.5 * (o.r / (e.r + o.r));
          e.x += (ox / od) * push;
          e.y += (oy / od) * push;
        }
      }
      e.x = clamp(e.x, e.r, WORLD_SIZE - e.r);
      e.y = clamp(e.y, e.r, WORLD_SIZE - e.r);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
    }
  }

  private nearestEnemy(maxRange: number): Enemy | undefined {
    const p = this.player;
    let best: Enemy | undefined;
    let bestD2 = maxRange * maxRange;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d2 = dist2(p.x, p.y, e.x, e.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  private fire(dt: number): void {
    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;
    const target = this.nearestEnemy(TARGET_RANGE);
    if (!target) {
      this.fireTimer = 0;
      return;
    }
    this.fireTimer = this.stats.fireCooldown;
    const p = this.player;
    const base = Math.atan2(target.y - p.y, target.x - p.x);
    const n = this.stats.projectiles;
    const speed = this.stats.projectileSpeed;
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.16;
      const pr = this.projectilePool.acquire();
      pr.x = p.x;
      pr.y = p.y;
      pr.vx = Math.cos(a) * speed;
      pr.vy = Math.sin(a) * speed;
      pr.r = PROJECTILE_RADIUS;
      pr.damage = this.stats.damage;
      pr.pierceLeft = this.stats.pierce;
      pr.life = PROJECTILE_LIFE;
      pr.spin = 0;
      pr.alive = true;
      pr.hitIds.length = 0;
      this.projectiles.push(pr);
    }
    this.events.sfx('shoot');
  }

  private slam(dt: number): void {
    if (this.stats.slamLevel <= 0) return;
    this.slamTimer -= dt;
    if (this.slamTimer > 0) return;
    const s = slamStats(this.stats.slamLevel);
    this.slamTimer = s.cooldown;
    const p = this.player;
    for (const e of this.grid.query(p.x, p.y, s.radius + MAX_ENEMY_RADIUS, this.nearby)) {
      if (!e.alive) continue;
      const reach = s.radius + e.r;
      if (dist2(p.x, p.y, e.x, e.y) > reach * reach) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      this.damageEnemy(e, s.damage, (e.x - p.x) / d, (e.y - p.y) / d, 40);
    }
    this.rings.push({ x: p.x, y: p.y, radius: 0, maxRadius: s.radius, life: 0.35, maxLife: 0.35, alive: true });
    this.shake = Math.max(this.shake, 6);
    this.events.sfx('slam');
  }

  private updateProjectiles(dt: number): void {
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.spin += dt * 12;
      pr.life -= dt;
      if (pr.life <= 0 || pr.x < -50 || pr.y < -50 || pr.x > WORLD_SIZE + 50 || pr.y > WORLD_SIZE + 50) {
        pr.alive = false;
        continue;
      }
      for (const e of this.grid.query(pr.x, pr.y, pr.r + MAX_ENEMY_RADIUS, this.nearby)) {
        if (!e.alive || pr.hitIds.includes(e.id)) continue;
        const reach = pr.r + e.r;
        if (dist2(pr.x, pr.y, e.x, e.y) > reach * reach) continue;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        this.damageEnemy(e, pr.damage, pr.vx / sp, pr.vy / sp, 10);
        pr.hitIds.push(e.id);
        if (pr.pierceLeft <= 0) {
          pr.alive = false;
          break;
        }
        pr.pierceLeft -= 1;
      }
    }
  }

  private damageEnemy(e: Enemy, amount: number, dirX: number, dirY: number, knockback: number): void {
    e.hp -= amount;
    e.hitFlash = 0.08;
    const k = e.kind === 'wall' ? knockback * 0.15 : knockback;
    e.x += dirX * k;
    e.y += dirY * k;
    this.emit(e.x, e.y, 3, '#ffffff', 120);
    this.events.sfx('hit');
    if (e.hp <= 0) this.killEnemy(e);
  }

  private killEnemy(e: Enemy): void {
    e.alive = false;
    this.kills += 1;
    const color = ENEMY_DEFS[e.kind].color;
    if (e.kind === 'wall') {
      for (let i = 0; i < 8; i++) this.dropOrb(e.x + range(this.rng, -30, 30), e.y + range(this.rng, -30, 30), e.xp / 8);
      this.emit(e.x, e.y, 40, color, 320);
      this.shake = Math.max(this.shake, 14);
    } else {
      this.dropOrb(e.x, e.y, e.xp);
      this.emit(e.x, e.y, 10, color, 200);
    }
    this.events.sfx('pop');
  }

  private dropOrb(x: number, y: number, value: number): void {
    if (this.orbs.length >= MAX_ORBS) {
      // Too many on the floor: fold the XP into the oldest orb rather than losing it.
      this.orbs[0]!.value += value;
      return;
    }
    this.orbs.push({ x, y, value, magnet: false, alive: true });
  }

  private checkContact(): void {
    const p = this.player;
    if (p.invuln > 0) return;
    for (const e of this.grid.query(p.x, p.y, p.r + MAX_ENEMY_RADIUS, this.nearby)) {
      if (!e.alive) continue;
      const reach = p.r + e.r;
      if (dist2(p.x, p.y, e.x, e.y) > reach * reach) continue;
      p.hp -= e.damage;
      p.invuln = INVULN_TIME;
      this.shake = Math.max(this.shake, 8);
      this.emit(p.x, p.y, 12, '#ff4d5e', 220);
      this.events.sfx('hurt');
      if (e.kind !== 'wall') {
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        e.x += ((e.x - p.x) / d) * 60;
        e.y += ((e.y - p.y) / d) * 60;
      }
      return;
    }
  }

  private updateOrbs(dt: number): void {
    const p = this.player;
    const pickup2 = this.stats.pickupRadius * this.stats.pickupRadius;
    const collect2 = (p.r + 6) * (p.r + 6);
    for (const o of this.orbs) {
      if (!o.alive) continue;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (!o.magnet && d2 < pickup2) o.magnet = true;
      if (o.magnet) {
        const d = Math.sqrt(d2) || 1;
        const step = Math.min(d, 560 * dt);
        o.x += (dx / d) * step;
        o.y += (dy / d) * step;
      }
      if (dist2(p.x, p.y, o.x, o.y) < collect2) {
        o.alive = false;
        this.addXp(o.value);
        this.events.sfx('pickup');
      }
    }
  }

  private addXp(amount: number): void {
    this.xp += amount;
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level += 1;
      this.pendingLevelUps += 1;
    }
  }

  private openLevelUp(): void {
    const choices = rollChoices(this.rng, this.upgradeLevels, 3);
    if (choices.length === 0) {
      // Everything maxed: convert pending level-ups into a heal.
      this.heal(this.stats.maxHp * 0.3 * this.pendingLevelUps);
      this.pendingLevelUps = 0;
      return;
    }
    this.choices = choices;
    this.phase = 'levelup';
    this.events.sfx('levelup');
    this.events.levelUp(choices);
  }

  private emit(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const pt = this.particlePool.acquire();
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.3 + 0.7 * this.rng());
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(a) * s;
      pt.vy = Math.sin(a) * s;
      pt.maxLife = 0.25 + 0.35 * this.rng();
      pt.life = pt.maxLife;
      pt.size = 2 + 2 * this.rng();
      pt.color = color;
      pt.alive = true;
      this.particles.push(pt);
    }
  }

  private updateParticles(dt: number): void {
    const drag = Math.pow(0.02, dt);
    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= drag;
      pt.vy *= drag;
      pt.life -= dt;
      if (pt.life <= 0) pt.alive = false;
    }
    compact(this.particles, (pt) => this.particlePool.release(pt));
  }

  private updateRings(dt: number): void {
    for (const ring of this.rings) {
      ring.life -= dt;
      ring.radius = ring.maxRadius * (1 - Math.max(0, ring.life) / ring.maxLife);
      if (ring.life <= 0) ring.alive = false;
    }
    compact(this.rings);
  }
}
