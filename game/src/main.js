// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over and rescued (win).
//
// ?seed=N fixes the grove. ?shot=start|day|night|pyre (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BUILT,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HOWL,
  EVENT_HURT,
  EVENT_OVER,
  EVENT_WIN,
  EVENT_WOLF_DOWN,
  createWorld,
} from './world.js';
import {
  ACTION_BUILD,
  ACTION_CONFIRM,
  ACTION_INTERACT,
  ACTION_MUTE,
  ACTION_PAUSE,
  createInput,
} from './input.js';
import { createSound } from './sound.js';
import {
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

// A hook for automated play-testing: the live world, nothing more.
window.__game = { world, state: world.state };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const info = { best: readBest(), score: world.score() };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, info);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.play('click');
    announce('Playing. Gather wood, stone and berries — and build a signal pyre before the wolves find you.');
  }

  function endRun(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    sound.play(won ? 'win' : 'over');
    announce(won
      ? `Rescued on day ${world.state.day}. Score ${world.score()}.`
      : `The grove takes you on day ${world.state.day}. Score ${world.score()}. Best ${best} days.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) sound.play('pickup');
    if (events & EVENT_HURT) sound.play('hurt');
    if (events & EVENT_WOLF_DOWN) sound.play('wolf');
    if (events & EVENT_BUILT) sound.play('build');
    if (events & EVENT_EAT) sound.play('eat');
    if (events & EVENT_HOWL) sound.play('wolf');
    if (events & EVENT_WIN) endRun(true);
    else if (events & EVENT_OVER) endRun(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
        startGame();
        // The click that started the game must not also swing the axe.
        while (input.takeClick() !== null) { /* drain */ }
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    const blueprint = input.takeBlueprint();
    if (blueprint >= 0) world.selectBlueprint(blueprint);
    if (actions & ACTION_INTERACT) handleEvents(world.interact());
    if (actions & ACTION_BUILD) handleEvents(world.place(['fire', 'shelter', 'pyre'][world.state.selected]));
    // Clicks swing the axe toward the click, naming the tree or wolf clicked on;
    // Space swings toward the mouse.
    const click = input.takeClick();
    if (click !== null) {
      const p = world.state.player;
      handleEvents(world.swing(Math.atan2(click.y - p.y, click.x - p.x), click.x, click.y));
    } else if (actions & ACTION_CONFIRM) {
      const m = input.mouse();
      const p = world.state.player;
      handleEvents(world.swing(Math.atan2(m.y - p.y, m.x - p.x)));
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, 0, true);
      return;
    }
    const move = input.move();
    const events = world.step(STEP, move.mx, move.my);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { best, score: world.score() });
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cindergrove. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
