import { describe, expect, it } from 'vitest';
import { STEP, WORLD_SIZE } from '../src/config';
import { Game, type GameEvents } from '../src/game';
import type { MoveInput } from '../src/types';

const STILL: MoveInput = { x: 0, y: 0 };

function recorder() {
  const log = { levelUps: 0, gameOvers: 0, sfx: new Map<string, number>() };
  const events: GameEvents = {
    levelUp: () => { log.levelUps++; },
    gameOver: () => { log.gameOvers++; },
    sfx: (name) => { log.sfx.set(name, (log.sfx.get(name) ?? 0) + 1); },
  };
  return { log, events };
}

/** Advance the simulation, auto-picking the first upgrade whenever a level-up appears. */
function simulate(game: Game, seconds: number, move: MoveInput = STILL): void {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps && game.phase !== 'gameover'; i++) {
    if (game.phase === 'levelup') game.chooseUpgrade(0);
    game.update(STEP, move);
  }
}

describe('Game', () => {
  it('does nothing until started', () => {
    const game = new Game();
    game.update(1, STILL);
    expect(game.phase).toBe('title');
    expect(game.time).toBe(0);
  });

  it('spawns enemies, throws plates and scores kills', () => {
    const { log, events } = recorder();
    const game = new Game(events);
    game.start(123);
    simulate(game, 20);
    expect(game.time).toBeGreaterThan(19);
    expect(game.kills).toBeGreaterThan(0);
    expect(log.sfx.get('shoot')).toBeGreaterThan(0);
  });

  it('pauses the run when a level-up is offered, and resumes after a pick', () => {
    const { log, events } = recorder();
    const game = new Game(events);
    game.start(7);
    game.stats.pickupRadius = WORLD_SIZE; // Vacuum up every orb so XP arrives quickly.
    for (let i = 0; i < 120 / STEP && game.phase === 'playing'; i++) game.update(STEP, STILL);
    expect(game.phase).toBe('levelup');
    expect(log.levelUps).toBe(1);
    expect(game.choices).toHaveLength(3);

    const frozenAt = game.time;
    game.update(STEP, STILL);
    expect(game.time).toBe(frozenAt);

    const picked = game.choices[0]!;
    game.chooseUpgrade(0);
    expect(game.upgradeLevels[picked.id]).toBe(1);
    expect(['playing', 'levelup']).toContain(game.phase);
  });

  it('is deterministic for the same seed and inputs', () => {
    const run = () => {
      const game = new Game();
      game.start(2024);
      simulate(game, 45, { x: 0.6, y: -0.3 });
      return { time: game.time, kills: game.kills, level: game.level, hp: game.player.hp, x: game.player.x };
    };
    expect(run()).toEqual(run());
  });

  it('keeps the player inside the arena', () => {
    const game = new Game();
    game.start(1);
    simulate(game, 15, { x: -1, y: -1 });
    expect(game.player.x).toBeGreaterThanOrEqual(game.player.r);
    expect(game.player.y).toBeGreaterThanOrEqual(game.player.r);
    expect(game.player.x).toBeLessThanOrEqual(WORLD_SIZE - game.player.r);
  });

  it('ends the run when HP runs out', () => {
    const { log, events } = recorder();
    const game = new Game(events);
    game.start(99);
    game.player.hp = 1;
    // Nerf offense so enemies reach the player.
    game.stats.damage = 0;
    simulate(game, 60);
    expect(game.phase).toBe('gameover');
    expect(log.gameOvers).toBe(1);
    expect(game.player.hp).toBe(0);
  });

  it('ignores pause toggles outside of play, and pauses during play', () => {
    const game = new Game();
    game.togglePause();
    expect(game.phase).toBe('title');
    game.start(5);
    game.togglePause();
    expect(game.phase).toBe('paused');
    game.update(1, STILL);
    expect(game.time).toBe(0);
    game.togglePause();
    expect(game.phase).toBe('playing');
  });

  it('resets cleanly between runs', () => {
    const game = new Game();
    game.start(3);
    simulate(game, 30);
    game.start(3);
    expect(game.time).toBe(0);
    expect(game.kills).toBe(0);
    expect(game.enemies).toHaveLength(0);
    expect(game.projectiles).toHaveLength(0);
    expect(game.player.hp).toBe(game.stats.maxHp);
  });
});
