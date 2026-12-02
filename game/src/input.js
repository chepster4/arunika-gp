// Keyboard and pointer input. Held keys give throttle and steering; one-shot
// presses (start, restart, pause, mute) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost or counted
// twice. Touch: the left and right halves of the screen steer, holding the
// middle drives.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let touchSteer = 0;
  let touchDrive = false;

  function press(code) {
    if (UP.has(code)) up = true;
    else if (DOWN.has(code)) down = true;
    else if (LEFT.has(code)) left = true;
    else if (RIGHT.has(code)) right = true;
    else if (CONFIRM.has(code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(code)) actions |= ACTION_MUTE;
    else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (press(event.code) && !event.repeat) event.preventDefault();
    else if (press(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  window.addEventListener('blur', () => {
    up = down = left = right = false;
    touchSteer = 0;
    touchDrive = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    if (x < 0.33) touchSteer = -1;
    else if (x > 0.66) touchSteer = 1;
    else touchDrive = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => {
    touchSteer = 0;
    touchDrive = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both (touch included). */
    steer() {
      if (touchSteer !== 0) return touchSteer;
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    throttle() {
      return up || touchDrive ? 1 : 0;
    },
    brake() {
      return down ? 1 : 0;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
