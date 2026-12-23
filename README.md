# Turbo Tembaga GP — Drift, Item & Shortcut Kart Cup: Win 3 Laps vs 7 Rivals

[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ahmadzaindev/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ahmadzaindev/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A complete original kart racer that runs offline in a desktop browser from its own
static files — no build step, no network requests, no external assets. Eight karts
on a sunset copper-coast circuit: hairpins worth drifting, comeback items that flip
races, boost pads on corner exits, and one golden dirt shortcut through the harbour
sweeper. Cross the checkered gantry first after 3 laps to lift the Copper Cup.

![On the grid](screenshots/1-grid.jpg)
![Drift boost, rocket ready](screenshots/2-race.jpg)
![Copper Cup champion](screenshots/3-finish.jpg)

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

- **Drive:** Arrow keys / WASD, or move the mouse to steer
- **Drift:** hold Shift while steering — release for a drift boost
- **Item:** Space, or click. Item boxes grant position-weighted items: leaders get
  peels and shields, trailers draw rockets, chili boosts and the invincible Copper Star
- **Shortcut:** cut the golden dirt inside the harbour sweeper at full speed
- **Pause / mute / restart:** P / M / R

Rivals race the line, drop peels, fire rockets and rubber-band just enough to keep
the pack honest. A hit spins a kart exactly once. Engine hum and jingles are
synthesised with WebAudio — there are no audio files.

## Structure

- `game/index.html` — page shell; loads `game/src/main.js` as a module
- `game/src/config.js` — tuning, rival roster, item table
- `game/src/track.js` — Copper Coast circuit builder (curves, hills, shortcut, items)
- `game/src/main.js` — race state, physics, items, AI, projection, shot scenes, autotest
- `game/src/render.js` — sky, road, karts, scenery and HUD painter
- `game/src/input.js` — keyboard + mouse controls
- `game/src/audio.js` — synthesised engine and effects
- `game/src/random.js` — deterministic seeded RNG
- `main.ts` — entry program: copies `game/` + `screenshots/` to the output and
  writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — kit library, unchanged

## Verify

- `?autotest=1&seed=7` runs a full autopilot race headlessly and reports the result
  in the page title: finished 1st, with drift boosts, item use and shortcut cuts counted.
- `?shot=grid|race|finish&seed=7` renders the deterministic screenshot scenes.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` builds the dossier locally.

MIT licensed. Built for the make.fun best kart racer game bounty.
