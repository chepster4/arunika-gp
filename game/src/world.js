// The race itself: the grid, the countdown, laps, positions and timing.
// It owns the cars and the track, advances them in fixed steps, and reports
// what happened as bit flags so the caller can beep, chime or announce
// without the race knowing about screens or sound.
//
// Lap counting: a lap only counts after the car has passed the halfway
// checkpoint, so cutting across the infield cannot fake a lap. Positions
// rank by lap, then by progress around the current lap.
import { FIELD_SIZE, LAPS, PALETTE, STEP } from './config.js';
import { createTrack } from './track.js';
import { createCar, separate } from './car.js';
import { createAi } from './ai.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_COUNT = 4;

const COUNT_STEP = 0.75;
/** Rival pace, slowest to quickest; the spread keeps the field close. */
const RIVAL_SKILLS = [0.93, 0.95, 0.96, 0.97, 0.99];

export function createRace(random) {
  const track = createTrack();
  const state = {
    cars: [],
    drivers: [],
    skids: [],
    dust: [],
    phase: 'title',
    countdown: 0,
    countShown: 4,
    raceTime: 0,
    lapTimes: [],
    lapStart: 0,
    bestLap: 0,
    positions: [],
    message: '',
    messageTime: 0,
  };

  function buildGrid() {
    state.cars = [];
    state.drivers = [];
    state.stepFns = [];
    for (let i = 0; i < FIELD_SIZE; i += 1) {
      const isPlayer = i === 0;
      // Two cars per row, the rows just behind the start line.
      const rowSpot = track.gridSpot(i);
      const made = createCar(track, {
        x: rowSpot.x,
        y: rowSpot.y,
        angle: rowSpot.angle,
        colour: isPlayer ? PALETTE.player : PALETTE.rivals[i - 1],
        number: i + 1,
        isPlayer,
        skill: isPlayer ? 1 : RIVAL_SKILLS[i - 1],
      });
      state.cars.push(made.car);
      state.stepFns.push(made.step);
      state.drivers.push(isPlayer ? null : createAi(track, made.car, made.car.skill));
    }
    state.positions = state.cars.map((_, i) => i + 1);
  }

  function reset() {
    buildGrid();
    state.skids = [];
    state.dust = [];
    state.phase = 'countdown';
    state.countdown = 0;
    state.countShown = 4;
    state.raceTime = 0;
    state.lapTimes = [];
    state.lapStart = 0;
    state.bestLap = 0;
    state.message = '';
    state.messageTime = 0;
    for (const car of state.cars) {
      car.lap = 1;
      car.finished = false;
      car.finishTime = 0;
      car.speed = 0;
      car.drift = 0;
      car.halfPassed = false;
    }
  }

  /** Order the cars by lap, then progress; returns positions (1-based) per car. */
  function rank() {
    const order = state.cars
      .map((car, i) => ({ i, lap: car.lap, progress: car.progress, finished: car.finished, finishTime: car.finishTime }))
      .sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.finished) return a.finishTime - b.finishTime;
        if (a.lap !== b.lap) return b.lap - a.lap;
        return b.progress - a.progress;
      });
    const positions = new Array(state.cars.length);
    order.forEach((entry, place) => {
      positions[entry.i] = place + 1;
    });
    state.positions = positions;
    return order;
  }

  function crossLine(car, events) {
    // A lap counts only if the car passed the halfway checkpoint of the
    // lap just run, so cutting across the infield cannot fake a lap.
    if (!car.halfPassed) return events;
    car.halfPassed = false;
    if (!car.isPlayer) {
      // Rivals count laps but never touch the player's lap clock.
      car.lap += 1;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
      }
      return events;
    }
    const now = state.raceTime;
    const lapTime = now - state.lapStart;
    state.lapTimes.push(lapTime);
    if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lapStart = now;
    car.lap += 1;
    if (car.lap > LAPS) {
      car.finished = true;
      car.finishTime = now;
      return events | EVENT_FINISH;
    }
    state.message = car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
    state.messageTime = 2.2;
    return events | EVENT_LAP;
  }

  /**
   * One fixed step. `drive` is { steer, throttle, brake } for the player.
   * Returns EVENT_* flags. During the countdown the cars hold still.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown += dt;
      const shown = 3 - Math.floor(state.countdown / COUNT_STEP);
      if (shown !== state.countShown) {
        state.countShown = shown;
        events |= EVENT_COUNT;
      }
      if (state.countdown >= COUNT_STEP * 3) {
        state.phase = 'racing';
        state.countShown = 0;
        state.raceTime = 0;
        state.lapStart = 0;
        state.message = 'GO!';
        state.messageTime = 1.1;
      }
      return events;
    }
    if (state.phase !== 'racing') return events;
    state.raceTime += dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    const leader = Math.max(...state.cars.map((c) => c.lap + c.progress));
    for (let i = 0; i < state.cars.length; i += 1) {
      const car = state.cars[i];
      if (car.finished) continue;
      const before = car.progress;
      let control;
      if (car.isPlayer) control = drive;
      else control = state.drivers[i].drive(dt, leader);
      const stepFn = state.stepFns[i];
      stepFn(dt, control.steer, control.throttle, control.brake, state.skids);
      // The halfway checkpoint arms the lap counter for this lap.
      if (car.progress > 0.5 && car.progress < 0.9) car.halfPassed = true;
      // Crossing the line: progress wraps from near 1 back to near 0.
      if (before > 0.85 && car.progress < 0.15) events |= crossLine(car, 0);
      // Dust where the tyres leave the asphalt, and behind a drifting car.
      if ((!car.onTrack && Math.abs(car.speed) > 120) || car.drift > 0.5) {
        if (random() < 0.5) {
          state.dust.push({
            x: car.x - Math.cos(car.velAngle) * 14 + (random() - 0.5) * 16,
            y: car.y - Math.sin(car.velAngle) * 14 + (random() - 0.5) * 16,
            life: 0.7,
            size: 5 + random() * 7,
          });
        }
      }
    }
    // The cars cannot occupy the same paint.
    for (let i = 0; i < state.cars.length; i += 1) {
      for (let j = i + 1; j < state.cars.length; j += 1) {
        separate(state.cars[i], state.cars[j]);
      }
    }
    for (const skid of state.skids) skid.life -= dt * 0.12;
    state.skids = state.skids.filter((s) => s.life > 0);
    if (state.skids.length > 900) state.skids.splice(0, state.skids.length - 900);
    for (const puff of state.dust) {
      puff.life -= dt;
      puff.size += dt * 14;
    }
    state.dust = state.dust.filter((p) => p.life > 0);
    rank();
    if (state.cars[0].finished) state.phase = 'finished';
    return events;
  }

  buildGrid();

  return { state, track, reset, step, rank };
}
