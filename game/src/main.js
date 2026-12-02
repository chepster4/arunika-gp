// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, countdown, play, paused and race over.
//
// ?seed=N fixes the rival field. ?shot=start|drift|pack|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, EVENT_COUNT, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, scene.screen, scene.best, race.track);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCount = 4;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    race.reset();
    screen = SCREEN_COUNTDOWN;
    lastCount = 4;
    announce('Arunika GP. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    if (race.state.bestLap > 0 && (best === 0 || race.state.bestLap < best)) {
      best = race.state.bestLap;
      saveBest(best);
    }
    const pos = race.state.positions[0] ?? 1;
    announce(`Race over. You finished position ${pos}. Best lap ${race.state.bestLap.toFixed(3)} seconds.`);
  }

  function handleEvents(events) {
    if (events & EVENT_COUNT) {
      const shown = race.state.countShown;
      if (shown !== lastCount) {
        lastCount = shown;
        if (shown >= 1 && shown <= 3) audio.countBeep(false);
        else if (shown === 0) audio.countBeep(true);
      }
    }
    if (events & EVENT_LAP) {
      audio.lapChime();
      announce(`Lap ${race.state.cars[0].lap} of 3.`);
    }
    if (events & EVENT_FINISH) {
      audio.finishFanfare();
      endRace();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = race.state.phase === 'countdown' ? SCREEN_COUNTDOWN : SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE || screen === SCREEN_PAUSED || screen === SCREEN_OVER) return;
    const drive = {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    };
    const events = race.step(STEP, drive);
    handleEvents(events);
    const player = race.state.cars[0];
    audio.update(player.speed, player.drift > 0.4, race.state.phase === 'racing');
    if (race.state.phase === 'racing') screen = SCREEN_PLAY;
    else if (race.state.phase === 'countdown') screen = SCREEN_COUNTDOWN;
    else if (race.state.phase === 'finished' && screen !== SCREEN_OVER) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race.state, screen, best, race.track);
  }

  // Leaving the tab pauses a running race rather than letting the pack go on.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Arunika GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
