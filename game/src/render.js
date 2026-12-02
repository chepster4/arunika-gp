// Drawing only: the race state and the current screen in, pixels out.
//
// The camera follows the player at a fixed zoom and never leaves the
// world, so the cars stay big while the minimap keeps the whole circuit in
// view. The HUD lives in screen space: lap and position top-left, speed
// top-centre, the minimap top-right, times bottom-left.
import { CAR, FIELD_SIZE, LAPS, PALETTE, VIEW, WORLD } from './config.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ZOOM = 0.92;
const MINIMAP = { x: 1030, y: 16, w: 234, h: 132 };
/** Decorative trees, fixed places around the outside of the circuit. */
const TREES = [
  [700, 120], [900, 110], [1300, 150], [1560, 300], [1800, 420],
  [1500, 980], [1100, 1010], [500, 1010], [120, 700], [90, 350],
  [420, 420], [1500, 620], [820, 480], [1150, 480], [620, 700],
];

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtSpeed(pxPerSec) {
  return String(Math.round(Math.abs(pxPerSec) * 0.367));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, camX: 0, camY: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h, title, lines, prompt) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.stroke();
    text(title, VIEW.width / 2, y + 64, 46, PALETTE.text, 'center', '700');
    lines.forEach((line, i) => {
      text(line, VIEW.width / 2, y + 116 + i * 30, 20, PALETTE.muted, 'center');
    });
    if (prompt) text(prompt, VIEW.width / 2, y + h - 30, 21, PALETTE.gold, 'center', '600');
  }

  /** The smoothed centreline as a Path2D, built once per track. */
  function trackPath(track) {
    const path = new Path2D();
    const pts = track.samples;
    path.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) path.lineTo(pts[i][0], pts[i][1]);
    path.closePath();
    return path;
  }

  function drawStartLine(track) {
    const i = track.startIndex;
    const x = track.samples[i][0];
    const y = track.samples[i][1];
    const angle = track.angleAt(i);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = -dy;
    const py = dx;
    const half = 62;
    const squares = 8;
    for (let s = 0; s < squares; s += 1) {
      const t0 = -half + (s * 2 * half) / squares;
      const t1 = -half + ((s + 1) * 2 * half) / squares;
      context.fillStyle = s % 2 === 0 ? '#ffffff' : '#111111';
      context.beginPath();
      context.moveTo(x + px * t0 - dx * 5, y + py * t0 - dy * 5);
      context.lineTo(x + px * t1 - dx * 5, y + py * t1 - dy * 5);
      context.lineTo(x + px * t1 + dx * 5, y + py * t1 + dy * 5);
      context.lineTo(x + px * t0 + dx * 5, y + py * t0 + dy * 5);
      context.closePath();
      context.fill();
    }
  }

  function drawWorld(state, track, path) {
    // Grass, with a few mown patches for texture.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    context.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 26; i += 1) {
      const x = (i * 397) % WORLD.width;
      const y = (i * 211) % WORLD.height;
      context.beginPath();
      context.ellipse(x, y, 130, 70, (i % 5) * 0.5, 0, Math.PI * 2);
      context.fill();
    }
    // Trees outside the asphalt.
    for (const [tx, ty] of TREES) {
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tx, ty, 22, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath();
      context.arc(tx - 6, ty - 6, 12, 0, Math.PI * 2);
      context.fill();
    }
    // Grandstand along the start straight.
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(560, 970, 480, 46);
    context.fillStyle = '#a8874e';
    for (let i = 0; i < 12; i += 1) context.fillRect(572 + i * 39, 978, 24, 12);
    context.fillStyle = PALETTE.text;
    context.font = `700 22px ${FONT}`;
    context.textAlign = 'center';
    context.fillText('ARUNIKA GRANDSTAND', 800, 1008);

    // The road: pale edge, asphalt, dashed centre line, kerbs at the corners.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 132;
    context.stroke(path);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = 120;
    context.stroke(path);
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 3;
    context.setLineDash([26, 30]);
    context.stroke(path);
    context.setLineDash([]);
    drawStartLine(track);

    // Skid marks, fading with age.
    for (const skid of state.skids) {
      context.strokeStyle = `rgba(15, 15, 18, ${0.55 * skid.life})`;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(skid.x1, skid.y1);
      context.lineTo(skid.x2, skid.y2);
      context.stroke();
    }
    // Dust puffs.
    for (const puff of state.dust) {
      context.fillStyle = `rgba(214, 200, 170, ${0.5 * puff.life})`;
      context.beginPath();
      context.arc(puff.x, puff.y, puff.size, 0, Math.PI * 2);
      context.fill();
    }
    // The cars, player last so it paints on top.
    const order = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of order) drawCar(car);
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    const half = CAR.length / 2;
    const wide = CAR.width / 2;
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.roundRect(-half + 2, -wide + 3, CAR.length, CAR.width, 6);
    context.fill();
    // Body.
    context.fillStyle = car.colour;
    context.beginPath();
    context.roundRect(-half, -wide, CAR.length, CAR.width, 6);
    context.fill();
    // Nose stripe and number roundel.
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    context.fillRect(-2, -wide, 5, CAR.width);
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-2, 0, 7, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#16181d';
    context.font = `700 10px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.number), -2, 0.5);
    context.textBaseline = 'alphabetic';
    // Windshield and rear window.
    context.fillStyle = 'rgba(20, 28, 40, 0.85)';
    context.fillRect(half - 13, -wide + 3, 7, CAR.width - 6);
    context.fillRect(-half + 4, -wide + 3, 5, CAR.width - 6);
    // Headlights.
    context.fillStyle = '#fff6c8';
    context.fillRect(half - 2, -wide + 2, 3, 4);
    context.fillRect(half - 2, wide - 6, 3, 4);
    context.restore();
    // Player marker: a small gold chevron above the player's car.
    if (car.isPlayer) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(car.x, car.y - 26);
      context.lineTo(car.x - 7, car.y - 36);
      context.lineTo(car.x + 7, car.y - 36);
      context.closePath();
      context.fill();
    }
  }

  function drawMinimap(state, track) {
    const { x, y, w, h } = MINIMAP;
    context.fillStyle = 'rgba(16, 19, 26, 0.88)';
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    context.strokeStyle = '#e8e8e8';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    context.beginPath();
    track.samples.forEach(([px, py], i) => {
      const mx = x + px * sx;
      const my = y + py * sy;
      if (i === 0) context.moveTo(mx, my);
      else context.lineTo(mx, my);
    });
    context.closePath();
    context.stroke();
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = 3;
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.isPlayer ? PALETTE.gold : car.colour;
      context.beginPath();
      context.arc(x + car.x * sx, y + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
    text('SIRKUIT ARUNIKA', x + 8, y + h - 8, 11, PALETTE.muted, 'left', '600');
  }

  function drawHud(state, screen, track) {
    const player = state.cars[0];
    const pos = state.positions[0] ?? 1;
    const lap = Math.min(player.lap, LAPS);
    // Top-left: lap + position.
    context.fillStyle = 'rgba(16, 19, 26, 0.88)';
    context.beginPath();
    context.roundRect(16, 16, 250, 84, 10);
    context.fill();
    text(`LAP ${lap}/${LAPS}`, 32, 52, 30, PALETTE.text, 'left', '800');
    text(player.finished ? 'FINISH' : `P${pos} / ${FIELD_SIZE}`, 32, 88, 22, pos === 1 ? PALETTE.gold : PALETTE.text, 'left', '700');
    text(fmtTime(state.raceTime), 250, 52, 20, PALETTE.muted, 'right');
    text(`BEST ${state.bestLap > 0 ? fmtTime(state.bestLap) : '--:--.---'}`, 250, 88, 16, PALETTE.muted, 'right');
    // Top-centre: speed.
    context.fillStyle = 'rgba(16, 19, 26, 0.88)';
    context.beginPath();
    context.roundRect(VIEW.width / 2 - 110, 16, 220, 84, 10);
    context.fill();
    text(fmtSpeed(player.speed), VIEW.width / 2 - 8, 76, 52, PALETTE.text, 'right', '800');
    text('km/h', VIEW.width / 2 + 4, 76, 20, PALETTE.muted, 'left', '600');
    const speedBar = Math.min(1, Math.abs(player.speed) / 540);
    context.fillStyle = '#2a2f3a';
    context.fillRect(VIEW.width / 2 - 92, 86, 184, 6);
    context.fillStyle = player.drift > 0.4 ? '#ff5a3c' : PALETTE.gold;
    context.fillRect(VIEW.width / 2 - 92, 86, 184 * speedBar, 6);
    if (player.drift > 0.4) text('DRIFT!', VIEW.width / 2, 130, 18, '#ff5a3c', 'center', '800');
    drawMinimap(state, track);
    // Bottom-left: lap times.
    if (state.lapTimes.length > 0) {
      const last = state.lapTimes[state.lapTimes.length - 1];
      text(`LAST LAP  ${fmtTime(last)}`, 32, VIEW.height - 28, 17, PALETTE.muted, 'left', '600');
    }
    context.fillStyle = 'rgba(16, 19, 26, 0.55)';
    context.fillRect(0, VIEW.height - 46, VIEW.width, 46);
    text('ARUNIKA GP  •  3 LAPS  •  ↑ gas   ↓ brake   ← → steer   P pause   M mute', VIEW.width / 2, VIEW.height - 28, 15, 'rgba(244, 246, 248, 0.75)', 'center');
    // Centre messages: countdown, GO, FINAL LAP.
    if (screen === SCREEN_COUNTDOWN) {
      const n = state.countShown;
      if (n >= 1 && n <= 3) {
        text(String(n), VIEW.width / 2, VIEW.height / 2 - 40, 120, PALETTE.gold, 'center', '800');
      }
    } else if (state.messageTime > 0 && state.message) {
      const big = state.message === 'GO!' || state.message === 'FINAL LAP';
      text(state.message, VIEW.width / 2, big ? VIEW.height / 2 - 60 : 150, big ? 84 : 40, state.message === 'FINAL LAP' ? PALETTE.gold : PALETTE.text, 'center', '800');
    }
  }

  /** Paint one frame: world through the camera, then the HUD or a panel. */
  function draw(state, screen, best, track) {
    const player = state.cars[0];
    // Camera: follow the player, clamped inside the world.
    const camW = VIEW.width / ZOOM;
    const camH = VIEW.height / ZOOM;
    view.camX = Math.max(0, Math.min(WORLD.width - camW, player.x - camW / 2));
    view.camY = Math.max(0, Math.min(WORLD.height - camH, player.y - camH / 2));
    const path = trackPath(track);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#10131a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // World space, through the camera.
    context.save();
    context.translate(-view.camX * ZOOM, -view.camY * ZOOM);
    context.scale(ZOOM, ZOOM);
    drawWorld({ ...state, track }, track, path);
    context.restore();
    // Screen space: HUD and panels.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen, track);
      panel(340, 190, 600, 330, 'ARUNIKA GP', [
        'A 3-lap sprint around the Arunika circuit.',
        'Six cars, one crown. Brake early, drift the hairpins,',
        'and keep it on the asphalt — the grass is slow.',
        '',
        `Best lap ${best > 0 ? fmtTime(best) : '—'}   •   ↑ ↓ ← → or W A S D to drive`,
      ], 'Press Space or click to start');
      return;
    }
    drawHud(state, screen, track);
    if (screen === SCREEN_PAUSED) {
      panel(340, 220, 600, 240, 'Paused', ['The pack is waiting on the grid.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const pos = state.positions[0] ?? 1;
      const lines = [
        `You finished P${pos} of ${FIELD_SIZE} in ${fmtTime(state.raceTime)}.`,
        `Best lap ${fmtTime(state.bestLap)}   •   All-time best ${fmtTime(best)}`,
        '',
        pos === 1 ? 'Champion of Arunika. The crown is yours.' : pos <= 3 ? 'On the podium. One more push and it is yours.' : 'The pack beat you this time. Rematch?',
      ];
      panel(340, 180, 600, 340, pos === 1 ? 'YOU WIN!' : 'Race over', lines, 'Press Space or click to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
