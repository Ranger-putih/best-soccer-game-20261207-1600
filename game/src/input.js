// Keyboard and pointer input. Held keys steer the controlled player; one-shot
// presses (pass, shoot, start, pause) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted
// twice. A mouse click passes the ball towards the clicked spot on the pitch.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PASS = new Set(['KeyK', 'Space']);
const SHOOT = new Set(['KeyX', 'KeyJ', 'KeyL']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  // Where the last pointer press landed, in logical pitch coordinates.
  let pointer = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const offsetX = (rect.width - FIELD.width * scale) / 2;
    const offsetY = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    let handled = true;
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else {
      // One-shot keys are independent, not exclusive: Space both starts
      // the game and passes the ball, so it must set both flags.
      handled = false;
      if (PASS.has(event.code) && !event.repeat) {
        actions |= ACTION_PASS;
        handled = true;
      }
      if (SHOOT.has(event.code) && !event.repeat) {
        actions |= ACTION_SHOOT;
        handled = true;
      }
      if (CONFIRM.has(event.code) && !event.repeat) {
        actions |= ACTION_CONFIRM;
        handled = true;
      }
      if (PAUSE.has(event.code) && !event.repeat) {
        actions |= ACTION_PAUSE;
        handled = true;
      }
    }
    if (handled) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    sprint = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = toLogical(event);
    actions |= ACTION_CONFIRM;
    // A click on the pitch is a pass towards that spot.
    actions |= ACTION_PASS;
    event.preventDefault();
  });

  return {
    /** Movement vector, normalised, from the held keys. */
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      const length = Math.hypot(x, y);
      if (length === 0) return { x: 0, y: 0 };
      return { x: x / length, y: y / length };
    },
    sprinting() {
      return sprint;
    },
    /** The pointer spot of the last click, or null. */
    pointerTarget() {
      const target = pointer;
      pointer = null;
      return target;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
