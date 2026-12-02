// The screenshot scenes behind ?shot=start|drift|pack|finish. Each one
// plays the real race forward from the grid for a fixed number of steps,
// the player's car steered by the same autopilot the rivals use, so the
// frame is what a real race looks like and the same seed always gives the
// same frame.
//
//   start  — the grid at the countdown, cars on the start straight, HUD full
//   drift  — mid-race in the hairpins, the player sliding with skid marks
//   pack   — lap 2, the six cars nose to tail on the back straight
//   finish — the final lap, the leader diving for the chequered line
import { STEP } from './config.js';
import { autopilot } from './ai.js';
import { angleDiff } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Drive the player's car with the autopilot for `seconds` of race time. */
function playForward(race, seconds, eventsOut) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const player = race.state.cars[0];
    const control = autopilot(race.track, player);
    const events = race.step(STEP, control);
    if (eventsOut) eventsOut.events |= events;
    if (race.state.phase === 'finished') break;
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it and
 * the best lap to show. Any other name stages the start scene.
 */
export function stageShot(name, race) {
  race.reset();
  const state = race.state;
  if (name === 'start') {
    // The grid, frozen a beat into the countdown: "3" on screen, the cars
    // lined up on the start straight behind the chequered line.
    state.phase = 'countdown';
    state.countdown = 0.2;
    state.countShown = 3;
    return { screen: SCREEN_COUNTDOWN, best: 0 };
  }
  if (name === 'drift') {
    // Race with the autopilot until the road ahead bends hard, then hold a
    // hard steer into that corner for half a second: a real slide, with
    // fresh skid marks, captured the instant it is on. A longer hold spins
    // the car off the asphalt, so the slide is short on purpose.
    const maxSteps = Math.round(25 / STEP);
    for (let index = 0; index < maxSteps; index += 1) {
      const player = state.cars[0];
      const control = autopilot(race.track, player);
      race.step(STEP, control);
      const bending = race.track.curvatureAhead(player.hint, 60);
      if (Math.abs(player.speed) > 230 && bending > 0.3) {
        const turn = angleDiff(race.track.angleAt(player.hint), race.track.angleAt((player.hint + 60) % race.track.count));
        const steer = turn > 0 ? 1 : -1;
        for (let j = 0; j < Math.round(0.5 / STEP); j += 1) {
          race.step(STEP, { steer, throttle: 0.9, brake: 0 });
        }
        break;
      }
    }
    return { screen: SCREEN_PLAY, best: state.bestLap };
  }
  if (name === 'pack') {
    playForward(race, 22);
    return { screen: SCREEN_PLAY, best: state.bestLap };
  }
  // finish: race until the player reaches the final lap, then run on to
  // the start straight so the chequered line and the pack are in frame.
  const guard = { events: 0 };
  for (let round = 0; round < 3; round += 1) {
    playForward(race, 30, guard);
    if (state.cars[0].lap >= 3) break;
  }
  state.message = 'FINAL LAP';
  state.messageTime = 99;
  playForward(race, 2, guard);
  const over = state.phase === 'finished';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.bestLap };
}
