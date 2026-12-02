// The circuit: a closed centreline sampled into dense points, plus the
// queries the cars and the race need — nearest point on the line, progress
// around a lap, and whether a position is on the asphalt.
//
// The centreline is smoothed by drawing a quadratic curve through the
// midpoint of each pair of control points (the classic midpoint technique),
// then sampled every few pixels so "nearest point" is a cheap scan.
import { START_AT, TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

const SAMPLE_STEP = 4;

/** The point halfway between a and b. */
function midpoint(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Sample the smoothed closed loop into dense [x, y] points. */
function sampleCentreline(points) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const mid = midpoint(p0, p1);
    const prevMid = midpoint(points[(i - 1 + n) % n], p0);
    // Walk the quadratic from the previous midpoint, through p0, to mid.
    const steps = Math.max(2, Math.round(Math.hypot(mid[0] - prevMid[0], mid[1] - prevMid[1]) / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const u = 1 - t;
      const x = u * u * prevMid[0] + 2 * u * t * p0[0] + t * t * mid[0];
      const y = u * u * prevMid[1] + 2 * u * t * p0[1] + t * t * mid[1];
      samples.push([x, y]);
    }
  }
  return samples;
}

/** Distance from (x, y) to the segment a-b, squared. */
function distToSegmentSq(x, y, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((x - a[0]) * dx + (y - a[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = a[0] + t * dx - x;
  const py = a[1] + t * dy - y;
  return px * px + py * py;
}

export function createTrack() {
  const samples = sampleCentreline(TRACK_POINTS);
  const count = samples.length;
  // Cumulative length along the samples, for the start-line offset.
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i += 1) {
    const next = samples[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(next[0] - samples[i][0], next[1] - samples[i][1]);
  }
  const length = cum[count];
  const startIndex = Math.floor(START_AT * count);

  /** Index of the sample nearest (x, y), searching near `hint` first. */
  function nearestIndex(x, y, hint) {
    let best = hint >= 0 ? hint : 0;
    let bestDist = Infinity;
    // A local window around the hint covers a car that moved one step;
    // fall back to a full scan when the hint is stale (a reset, a spin).
    const window = 60;
    for (let off = -window; off <= window; off += 1) {
      const i = (hint + off + count) % count;
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    if (bestDist < 64 * 64) return best;
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i][0] - x;
      const dy = samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  /** Progress around one lap, 0 at the start line, 1 just before it again. */
  function progressAt(index) {
    return (((index - startIndex) % count) + count) % count / count;
  }

  /** Direction of the centreline at sample `index`, as an angle. */
  function angleAt(index) {
    const a = samples[(index - 2 + count) % count];
    const b = samples[(index + 2) % count];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  /** How sharp the road ahead is: 0 on a straight, up to ~1 in a hairpin. */
  function curvatureAhead(index, aheadSamples) {
    const a1 = angleAt(index);
    const a2 = angleAt((index + aheadSamples) % count);
    let diff = a2 - a1;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff);
  }

  /** True when (x, y) is on the asphalt. */
  function onTrack(x, y, hint) {
    const i = nearestIndex(x, y, hint);
    const a = samples[i];
    const b = samples[(i + 1) % count];
    return distToSegmentSq(x, y, a, b) <= TRACK_HALF_WIDTH * TRACK_HALF_WIDTH;
  }

  /**
   * A grid slot on the start straight: two cars per row, the rows sitting
   * just behind the start line, so the whole grid is on the straight.
   */
  function gridSpot(slot) {
    const index = (startIndex - 24 - Math.floor(slot / 2) * 16 + count * 2) % count;
    const angle = angleAt(index);
    const side = slot % 2 === 0 ? -1 : 1;
    const lateral = side * 26;
    const x = samples[index][0] + Math.cos(angle + Math.PI / 2) * lateral;
    const y = samples[index][1] + Math.sin(angle + Math.PI / 2) * lateral;
    return { x, y, angle };
  }

  return {
    samples,
    count,
    length,
    startIndex,
    nearestIndex,
    progressAt,
    angleAt,
    curvatureAhead,
    onTrack,
    gridSpot,
  };
}
