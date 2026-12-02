// One racing car: position, heading, speed and the drift that makes a
// hard corner feel like one. The car has a heading (where its nose points)
// and a velocity direction that lags behind it while drifting, so the tail
// steps out and the tyres leave marks.
//
// A car is plain data plus step(); nothing here draws or reads input, so
// the player and the rivals share exactly the same physics.
import { CAR, TRACK_HALF_WIDTH } from './config.js';

/** Smallest signed angle from a to b, in (-PI, PI]. */
export function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function createCar(track, opts) {
  const car = {
    x: opts.x,
    y: opts.y,
    angle: opts.angle,
    speed: 0,
    /** Velocity direction; equals heading except while drifting. */
    velAngle: opts.angle,
    /** 0 on a straight, up to 1 in a full slide. */
    drift: 0,
    /** Centreline sample nearest the car, kept between steps. */
    hint: 0,
    progress: 0,
    /** True once the car passed halfway round the current lap. */
    halfPassed: false,
    lap: 1,
    finished: false,
    finishTime: 0,
    onTrack: true,
    offTrackTime: 0,
    colour: opts.colour,
    number: opts.number,
    isPlayer: !!opts.isPlayer,
    skill: opts.skill ?? 1,
  };
  car.hint = track.nearestIndex(car.x, car.y, 0);
  car.progress = track.progressAt(car.hint);

  /**
   * One fixed step. `steer` is -1..1 (left..right), `throttle` 0..1 and
   * `brake` 0..1. `skids` collects fresh skid-mark segments when the car
   * slides; the caller owns the list.
   */
  function step(dt, steer, throttle, brake, skids) {
    const wasOnTrack = car.onTrack;
    car.hint = track.nearestIndex(car.x, car.y, car.hint);
    car.onTrack = track.onTrack(car.x, car.y, car.hint);
    if (!car.onTrack) car.offTrackTime += dt;
    else car.offTrackTime = 0;

    const top = (car.onTrack ? CAR.topSpeed : CAR.grassTopSpeed) * car.skill;
    if (throttle > 0 && car.speed < top) {
      car.speed += CAR.accel * throttle * dt * (car.onTrack ? 1 : 0.55);
    }
    if (brake > 0) {
      car.speed -= CAR.brake * brake * dt;
      if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;
    }
    // Rolling drag, plus the grass pulling at the car.
    car.speed -= car.speed * (car.onTrack ? 0.12 : 0.9) * dt;
    if (Math.abs(car.speed) < 4 && throttle === 0) car.speed = 0;

    // Steering bites less as speed rises; a hard steer at speed starts a drift.
    const speedFactor = 1 / (1 + Math.abs(car.speed) / 420);
    const steerAmount = CAR.steerRate * speedFactor * steer * dt;
    const wantDrift = Math.abs(steer) > 0.75 && Math.abs(car.speed) > CAR.driftSpeed && car.onTrack;
    car.drift = Math.max(0, Math.min(1, car.drift + (wantDrift ? dt * 3 : -dt * 4)));
    car.angle += steerAmount * (1 + car.drift * 0.9);
    // The velocity direction chases the heading: fast on grip, slow in a slide.
    const chase = car.drift > 0 ? 3.2 : 14;
    car.velAngle += angleDiff(car.velAngle, car.angle) * Math.min(1, chase * dt);
    // A slide scrubs a little speed, which is what makes braking early pay.
    if (car.drift > 0.4) car.speed -= car.speed * 0.25 * car.drift * dt;

    const prevX = car.x;
    const prevY = car.y;
    car.x += Math.cos(car.velAngle) * car.speed * dt;
    car.y += Math.sin(car.velAngle) * car.speed * dt;

    if (car.drift > 0.45 && Math.abs(car.speed) > 240 && skids) {
      skids.push({ x1: prevX, y1: prevY, x2: car.x, y2: car.y, life: 1 });
    }
    car.progress = track.progressAt(car.hint);
    return wasOnTrack;
  }

  return { car, step };
}

/** Push two overlapping cars apart so the field cannot drive through itself. */
export function separate(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.length * 0.85;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // A shove costs a little speed to both cars.
  a.speed *= 0.985;
  b.speed *= 0.985;
}
