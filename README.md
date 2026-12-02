[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/chepster4/arunika-gp/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/chepster4/arunika-gp/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

# Arunika GP

An original top-down racing game for the [make.fun "Make the best racing game" bounty](https://make.fun/c/best-racing-game-20261202-2000). Pure HTML5 canvas + vanilla JavaScript, no libraries, no network requests, no build step — open `game/index.html` in a desktop browser and play.

## The game

A 3-lap sprint around the Sirkuit Arunika, an original circuit with a
double-dip top section that is easy to recognise from a single screenshot.
Six cars on the grid — you in orange against five rivals — a chequered
start/finish line, lap counter, speed readout in km/h, live positions,
race timer, best lap, and a minimap that always shows the whole circuit.

- **Drive:** ↑ / W gas, ↓ / S brake and reverse, ← → / A D steer, P pause, M mute. Touch works too: left and right halves steer, the middle drives.
- **Drift:** steer hard at speed and the tail steps out — skid marks stay on the asphalt, dust kicks up, and a DRIFT! callout shows on the HUD. A slide scrubs speed, so braking early for the hairpins pays.
- **Off track:** the grass is slow and dusty; keep it on the asphalt.
- **Rivals:** five AI drivers with their own pace and racing line, braking for the corners ahead and keeping the field close all race.
- **Sound:** fully synthesised WebAudio — engine hum that follows speed, skid noise, countdown beeps, lap chime, finish fanfare. No audio files.
- **Screens:** title, 3-2-1-GO countdown, race, paused, and a results screen with your finishing position and lap times. Best lap is kept in the browser.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and the game loop
- `game/src/config.js` — tuning numbers, circuit points, palette
- `game/src/track.js` — circuit geometry: centreline, progress, lap line
- `game/src/car.js` — car physics, drift, car-to-car separation
- `game/src/ai.js` — rival driving: line following, corner braking, rubber band
- `game/src/world.js` — the race: grid, countdown, laps, positions, timing
- `game/src/render.js` — camera, track, cars, HUD, minimap, panels
- `game/src/input.js` — keyboard and touch input
- `game/src/audio.js` — synthesised sound
- `game/src/shots.js` — the four staged screenshot scenes
- `shots.json` — which scene each screenshot in `screenshots/` shows
