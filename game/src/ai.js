// The rivals' driving: follow the centreline, brake for the corner ahead,
// hold a personal line through it, and keep the field close.
//
// Each rival aims at a point ahead on the centreline — further ahead the
// faster it goes — and eases off the throttle when the road ahead bends.
// A small rubber band keeps the pack together: a rival far behind the
// player gains a little pace, one far ahead loses a little.
import { angleDiff } from './car.js';

export function createAi(track, car, skill) {
  /** Lateral offset from the centreline, in pixels: this car's own line. */
  const lateral = (skill - 0.95) * 260;

  /**
   * Steer/throttle/brake for one step. `leaderProgress` is the furthest
   * progress any car has reached this lap, used for the rubber band.
   */
  function drive(dt, leaderProgress) {
    const hint = car.hint;
    const lookAhead = Math.round(28 + Math.abs(car.speed) * 0.11);
    const targetIndex = (hint + lookAhead) % track.count;
    const tx = track.samples[targetIndex][0];
    const ty = track.samples[targetIndex][1];
    const angle = track.angleAt(targetIndex);
    const ax = tx + Math.cos(angle + Math.PI / 2) * lateral;
    const ay = ty + Math.sin(angle + Math.PI / 2) * lateral;

    const want = Math.atan2(ay - car.y, ax - car.x);
    const diff = angleDiff(car.angle, want);
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Brake before a bend: the sharper the road ahead, the slower the target.
    const bend = track.curvatureAhead(hint, Math.round(lookAhead * 1.6));
    const cornerSpeed = 540 - Math.min(1, bend * 1.4) * 300;
    const gap = leaderProgress - car.progress;
    const rubber = gap > 0.12 ? 1.06 : gap < -0.12 ? 0.94 : 1;
    const targetSpeed = cornerSpeed * skill * rubber;
    const throttle = car.speed < targetSpeed ? 1 : 0;
    const brake = car.speed > targetSpeed + 40 ? 1 : 0;
    return { steer, throttle, brake };
  }

  return { drive };
}

/** The same steering, for the screenshot autopilot driving the player's car. */
export function autopilot(track, car) {
  const ai = createAi(track, car, 0.98);
  return ai.drive(0, car.progress);
}
