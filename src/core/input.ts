import type { MoveInput } from '../types';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space',
]);

export interface Stick {
  active: boolean;
  pointerId: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
}

/** Keyboard plus a floating virtual joystick for touch screens. */
export class Input {
  static readonly STICK_RADIUS = 50;

  readonly stick: Stick = { active: false, pointerId: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private readonly held = new Set<string>();
  private readonly pressed: string[] = [];

  constructor(private readonly surface: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.push(e.code);
      this.held.add(e.code);
      if (GAME_KEYS.has(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    surface.addEventListener('pointerdown', (e) => this.onDown(e));
    surface.addEventListener('pointermove', (e) => this.onMove(e));
    surface.addEventListener('pointerup', (e) => this.onUp(e));
    surface.addEventListener('pointercancel', (e) => this.onUp(e));
  }

  /** Movement intent; length may exceed 1 (the game normalizes it). */
  move(): MoveInput {
    let x = 0;
    let y = 0;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) x -= 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) x += 1;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) y -= 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) y += 1;
    if (this.stick.active) {
      x += this.stick.x;
      y += this.stick.y;
    }
    return { x, y };
  }

  /** Key codes pressed since the last call (one entry per press, no auto-repeat). */
  takePressed(): string[] {
    return this.pressed.splice(0);
  }

  private onDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse' || this.stick.active) return;
    Object.assign(this.stick, { active: true, pointerId: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    try {
      this.surface.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety; the joystick still works without it.
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.stick.active || e.pointerId !== this.stick.pointerId) return;
    const dx = e.clientX - this.stick.ox;
    const dy = e.clientY - this.stick.oy;
    const len = Math.hypot(dx, dy);
    const mag = Math.min(len, Input.STICK_RADIUS) / Input.STICK_RADIUS;
    this.stick.x = len > 0 ? (dx / len) * mag : 0;
    this.stick.y = len > 0 ? (dy / len) * mag : 0;
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.stick.pointerId) return;
    Object.assign(this.stick, { active: false, pointerId: -1, x: 0, y: 0 });
  }
}
