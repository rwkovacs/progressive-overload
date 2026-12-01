# Progressive Overload

A gym-themed survival arena game for the browser. Fatigue, Cramps and Plateaus close in from every side; you throw weight plates at whatever gets closest, pick up protein to level up, and build your run out of upgrades. Every minute the enemies get heavier, and every two minutes **The Wall** shows up.

**[▶ Play it in your browser](https://rwkovacs.github.io/progressive-overload/)** (desktop or phone, no install)

![Gameplay screenshot](docs/screenshot.png)

## How to play

| | |
|---|---|
| Move | `WASD` or arrow keys. On a phone, drag anywhere. |
| Attack | Automatic. You throw plates at the nearest enemy. |
| Level up | Collect the blue protein drops, then pick 1 of 3 upgrades (`1` `2` `3` or tap) |
| Pause / mute | `P` or `Esc` / `M` |

Ten upgrades stack across a run: Heavier Plates, Faster Reps, Extra Plate, Drop Set (pierce), Explosive Reps, Cardio Day, Protein Shake (magnet), Deload Week, Rest Day (regen) and Ground Slam (area knockback). Your best time is saved locally.

## Tech

- **TypeScript (strict) + Canvas 2D**, bundled with Vite. No game engine and no art or audio files: everything is drawn and synthesized at runtime, and the whole game is about 11 KB gzipped.
- **Fixed-timestep simulation** (60 Hz) decoupled from rendering, so gameplay runs the same on a 60 Hz phone and a 144 Hz monitor.
- **Deterministic runs.** All randomness comes from a seeded PRNG, so the same seed and inputs always produce the same run. The test suite relies on this.
- **Spatial hash broad phase** for collisions and crowd separation, so hundreds of enemies stay cheap (about O(n) per frame instead of O(n²)).
- **Object pooling** for projectiles and particles to keep garbage collection out of the hot loop.
- **Data-driven tuning.** Spawn rate, HP scaling, enemy mix, boss timing and the XP curve are small pure functions in [`src/director.ts`](src/director.ts). Upgrades are a declarative table in [`src/upgrades.ts`](src/upgrades.ts). Balancing means editing numbers, not logic.
- **Clean layering.** [`Game`](src/game.ts) holds all rules and state and never touches the DOM, canvas or clock. It reports level-ups, game over and sound cues through callbacks, and rendering, audio and UI subscribe to them.
- **Tested** with Vitest: the RNG, spatial hash, pooling, pacing curves and upgrades, plus headless simulations of whole runs (spawning, scoring, level-ups, death, determinism, resets).
- **CI/CD.** GitHub Actions type-checks, tests and builds every push, then deploys to GitHub Pages.

```
src/
  game.ts        simulation: player, enemies, plates, pickups, level-ups
  director.ts    difficulty and pacing curves (pure functions)
  upgrades.ts    stats and the upgrade table
  render.ts      Canvas 2D renderer and HUD
  ui.ts          DOM overlays (title, level-up cards, pause, game over)
  audio.ts       Web Audio sound effects (synthesized)
  main.ts        bootstrapping and the fixed-timestep loop
  core/          seeded RNG, spatial hash, object pool, input, helpers
tests/           unit tests and headless game simulations
```

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + simulation tests
npm run build      # type-check and production build into dist/
```

## License

MIT © Ronald Kovacs
