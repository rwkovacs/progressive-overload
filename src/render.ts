import { ENEMY_DEFS, WORLD_SIZE } from './config';
import { Input, type Stick } from './core/input';
import { clamp, formatTime } from './core/util';
import type { Game } from './game';
import type { Enemy, Player } from './types';

const TILE = 80;
const COLORS = {
  void: '#0b0d12',
  floor: '#15181f',
  tile: '#1c2029',
  border: '#2c3240',
  player: '#f4f1ea',
  bar: '#9aa3b2',
  plateDark: '#2b2f38',
  plate: '#c9ced6',
  orb: '#4de1ff',
  hp: '#ff4d5e',
  xp: '#4de1ff',
  text: '#e8eaf0',
  dim: '#8b93a5',
} as const;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export interface RenderOptions {
  width: number;
  height: number;
  stick: Stick;
  muted: boolean;
}

export function render(ctx: CanvasRenderingContext2D, game: Game, opts: RenderOptions): void {
  const { width: w, height: h } = opts;
  const p = game.player;
  const camX = w >= WORLD_SIZE ? (WORLD_SIZE - w) / 2 : clamp(p.x - w / 2, 0, WORLD_SIZE - w);
  const camY = h >= WORLD_SIZE ? (WORLD_SIZE - h) / 2 : clamp(p.y - h / 2, 0, WORLD_SIZE - h);
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;

  ctx.fillStyle = COLORS.void;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(Math.round(-camX + shakeX), Math.round(-camY + shakeY));
  const view = { x0: camX - 60, y0: camY - 60, x1: camX + w + 60, y1: camY + h + 60 };
  const onScreen = (x: number, y: number, r: number) => x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1;

  drawFloor(ctx, camX, camY, w, h);

  for (const ring of game.rings) {
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  for (const o of game.orbs) {
    if (!onScreen(o.x, o.y, 8)) continue;
    const s = o.value >= 5 ? 7 : 5;
    ctx.fillStyle = 'rgba(77, 225, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(o.x, o.y, s * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.orb;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y - s);
    ctx.lineTo(o.x + s, o.y);
    ctx.lineTo(o.x, o.y + s);
    ctx.lineTo(o.x - s, o.y);
    ctx.closePath();
    ctx.fill();
  }

  for (const e of game.enemies) {
    if (e.alive && onScreen(e.x, e.y, e.r)) drawEnemy(ctx, e, p);
  }

  for (const pr of game.projectiles) {
    if (!pr.alive || !onScreen(pr.x, pr.y, pr.r)) continue;
    ctx.fillStyle = 'rgba(201, 206, 214, 0.18)';
    ctx.beginPath();
    ctx.arc(pr.x - pr.vx * 0.02, pr.y - pr.vy * 0.02, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.plate;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.floor;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COLORS.plateDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pr.x + Math.cos(pr.spin) * pr.r * 0.45, pr.y + Math.sin(pr.spin) * pr.r * 0.45);
    ctx.lineTo(pr.x + Math.cos(pr.spin) * pr.r, pr.y + Math.sin(pr.spin) * pr.r);
    ctx.stroke();
  }

  drawPlayer(ctx, p);

  for (const pt of game.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (game.phase !== 'title') drawHud(ctx, game, w, opts.muted);
  if (opts.stick.active) drawStick(ctx, opts.stick);
}

function drawFloor(ctx: CanvasRenderingContext2D, camX: number, camY: number, w: number, h: number): void {
  ctx.fillStyle = COLORS.floor;
  ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);
  ctx.strokeStyle = COLORS.tile;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const x0 = Math.max(0, Math.floor(camX / TILE) * TILE);
  const x1 = Math.min(WORLD_SIZE, camX + w);
  const y0 = Math.max(0, Math.floor(camY / TILE) * TILE);
  const y1 = Math.min(WORLD_SIZE, camY + h);
  for (let x = x0; x <= x1; x += TILE) {
    ctx.moveTo(x, Math.max(0, camY));
    ctx.lineTo(x, y1);
  }
  for (let y = y0; y <= y1; y += TILE) {
    ctx.moveTo(Math.max(0, camX), y);
    ctx.lineTo(x1, y);
  }
  ctx.stroke();
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, WORLD_SIZE, WORLD_SIZE);
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, p: Player): void {
  const def = ENEMY_DEFS[e.kind];
  ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : def.color;
  ctx.beginPath();
  if (e.kind === 'plateau') ctx.roundRect(e.x - e.r, e.y - e.r, e.r * 2, e.r * 2, 8);
  else ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
  ctx.fill();

  if (e.kind === 'wall') {
    ctx.strokeStyle = 'rgba(232, 179, 63, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Eyes that track the player.
  const a = Math.atan2(p.y - e.y, p.x - e.x);
  const fx = Math.cos(a);
  const fy = Math.sin(a);
  const eyeR = Math.max(2, e.r * 0.22);
  const spread = e.r * 0.38;
  for (const side of [-1, 1]) {
    const ex = e.x + fx * e.r * 0.35 - fy * spread * side;
    const ey = e.y + fy * e.r * 0.35 + fx * spread * side;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath();
    ctx.arc(ex + fx * eyeR * 0.4, ey + fy * eyeR * 0.4, eyeR * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Player): void {
  const blinking = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0;
  if (blinking) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing);
  // Barbell held across the body, perpendicular to the direction of travel.
  ctx.strokeStyle = COLORS.bar;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -p.r - 12);
  ctx.lineTo(0, p.r + 12);
  ctx.stroke();
  ctx.fillStyle = COLORS.plateDark;
  ctx.fillRect(-5, -p.r - 16, 10, 8);
  ctx.fillRect(-5, p.r + 8, 10, 8);
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(0, 0, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(p.r * 0.55, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color: string): void {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
}

function drawHud(ctx: CanvasRenderingContext2D, game: Game, w: number, muted: boolean): void {
  const pad = 16;
  const barW = Math.min(240, w * 0.4);
  const p = game.player;

  bar(ctx, pad, pad, barW, 14, p.hp / game.stats.maxHp, COLORS.hp);
  bar(ctx, pad, pad + 20, barW, 6, game.xp / game.xpNeeded, COLORS.xp);
  ctx.fillStyle = COLORS.text;
  ctx.font = `600 12px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.ceil(p.hp)} / ${Math.round(game.stats.maxHp)}`, pad + 6, pad + 7.5);
  ctx.fillStyle = COLORS.dim;
  ctx.fillText(`LV ${game.level}`, pad, pad + 38);

  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText(formatTime(game.time), w / 2, pad + 12);

  ctx.textAlign = 'right';
  ctx.font = `600 14px ${FONT}`;
  ctx.fillText(`${game.kills} KO`, w - pad, pad + 8);
  if (muted) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('MUTED', w - pad, pad + 28);
  }

  const boss = game.boss;
  if (boss) {
    const bw = Math.min(420, w - 2 * pad);
    const bx = (w - bw) / 2;
    const by = pad + 40;
    bar(ctx, bx, by, bw, 8, boss.hp / boss.maxHp, ENEMY_DEFS.wall.color);
    ctx.textAlign = 'center';
    ctx.fillStyle = ENEMY_DEFS.wall.color;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText('THE WALL', w / 2, by + 20);
  }
}

function drawStick(ctx: CanvasRenderingContext2D, stick: Stick): void {
  const r = Input.STICK_RADIUS;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(stick.ox, stick.oy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.arc(stick.ox + stick.x * r, stick.oy + stick.y * r, 20, 0, Math.PI * 2);
  ctx.fill();
}
