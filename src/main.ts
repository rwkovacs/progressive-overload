import './style.css';
import { Sfx } from './audio';
import { STEP } from './config';
import { Input } from './core/input';
import { formatTime } from './core/util';
import { Game } from './game';
import { render } from './render';
import { Overlay } from './ui';

const BEST_KEY = 'progressive-overload:best';
const MAX_STEPS_PER_FRAME = 5;

function loadBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBest(seconds: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(seconds));
  } catch {
    // Storage can be unavailable (private mode, sandboxed iframes); the record just won't persist.
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#game');
const overlayRoot = document.querySelector<HTMLElement>('#overlay');
const ctx = canvas?.getContext('2d');
if (!canvas || !overlayRoot || !ctx) throw new Error('Progressive Overload: missing #game canvas or #overlay');

const overlay = new Overlay(overlayRoot);
const input = new Input(canvas);
const sfx = new Sfx();
let best = loadBest();

const game = new Game({
  levelUp: (choices) => overlay.levelUp(choices, game.upgradeLevels, pickUpgrade),
  gameOver: () => {
    const newBest = game.time > best;
    if (newBest) {
      best = game.time;
      saveBest(best);
    }
    overlay.gameOver(
      { time: formatTime(game.time), level: game.level, kills: game.kills, best: formatTime(best), newBest },
      startRun,
    );
  },
  sfx: (name) => sfx.play(name),
});

function startRun(): void {
  sfx.unlock();
  overlay.hide();
  game.start();
}

function pickUpgrade(index: number): void {
  game.chooseUpgrade(index);
  // A double level-up re-opens the cards immediately; only hide once play resumes.
  if (game.phase === 'playing') overlay.hide();
}

function pause(): void {
  if (game.phase !== 'playing') return;
  game.togglePause();
  overlay.paused(resume);
}

function resume(): void {
  if (game.phase !== 'paused') return;
  game.togglePause();
  overlay.hide();
}

const PICK_KEYS = [['Digit1', 'Numpad1'], ['Digit2', 'Numpad2'], ['Digit3', 'Numpad3']];

function handleKeys(): void {
  for (const code of input.takePressed()) {
    if (code === 'KeyM') {
      sfx.toggleMute();
      continue;
    }
    switch (game.phase) {
      case 'title':
      case 'gameover':
        if (code === 'Enter' || code === 'Space') startRun();
        break;
      case 'playing':
        if (code === 'KeyP' || code === 'Escape') pause();
        break;
      case 'paused':
        if (code === 'KeyP' || code === 'Escape' || code === 'Enter' || code === 'Space') resume();
        break;
      case 'levelup': {
        const index = PICK_KEYS.findIndex((keys) => keys.includes(code));
        if (index >= 0) pickUpgrade(index);
        break;
      }
    }
  }
}

let viewW = 0;
let viewH = 0;
let dpr = 1;

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas!.width = Math.round(viewW * dpr);
  canvas!.height = Math.round(viewH * dpr);
  canvas!.style.width = `${viewW}px`;
  canvas!.style.height = `${viewH}px`;
  game.viewWidth = viewW;
  game.viewHeight = viewH;
}

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

let last = performance.now();
let accumulator = 0;

/** Fixed-timestep loop: simulate in 1/60 s steps, render once per animation frame. */
function frame(now: number): void {
  accumulator += Math.min(0.25, (now - last) / 1000);
  last = now;
  handleKeys();
  let steps = 0;
  while (accumulator >= STEP && steps < MAX_STEPS_PER_FRAME) {
    game.update(STEP, input.move());
    accumulator -= STEP;
    steps++;
  }
  if (steps === MAX_STEPS_PER_FRAME) accumulator = 0; // Way behind (tab was asleep): drop the backlog.

  ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  render(ctx!, game, { width: viewW, height: viewH, stick: input.stick, muted: sfx.muted });
  requestAnimationFrame(frame);
}

resize();
overlay.title(best > 0 ? formatTime(best) : null, startRun);
requestAnimationFrame(frame);
