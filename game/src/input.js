// Keyboard and pointer input. Held keys give a movement vector; one-shot presses
// (start, pause, eat, build, mute) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
// Clicks are queued with their position in the grove's own coordinates, so the
// axe swings toward what the player clicked on.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_INTERACT = 4;
export const ACTION_BUILD = 8;
export const ACTION_MUTE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let blueprint = -1;
  const clicks = [];
  const mouse = { x: FIELD.width / 2, y: FIELD.height / 2 };

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (event.code === 'KeyE') actions |= ACTION_INTERACT;
    else if (event.code === 'KeyB') actions |= ACTION_BUILD;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
    else if (event.code === 'Digit1') blueprint = 0;
    else if (event.code === 'Digit2') blueprint = 1;
    else if (event.code === 'Digit3') blueprint = 2;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    clicks.push(p);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** Movement vector from the held keys, each component in -1..1. */
    move() {
      const mx = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0)
        - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);
      const my = (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0)
        - (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0);
      return { mx, my };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The blueprint key pressed since the last call (0, 1, 2), or -1. */
    takeBlueprint() {
      const taken = blueprint;
      blueprint = -1;
      return taken;
    },
    /** The oldest unhandled click, or null. */
    takeClick() {
      return clicks.shift() ?? null;
    },
    /** Where the pointer is now, in grove coordinates. */
    mouse() {
      return mouse;
    },
  };
}
