// The screenshot scenes behind ?shot=start|day|night|pyre. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest node of a kind, chop it, build where told), so the
// frame is what a real game looks like and the same seed always gives the same frame.
import { DAY_SECONDS, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const MAX_STEPS = 6000;

/** One step toward a point. */
function stepToward(world, tx, ty) {
  const p = world.state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  world.step(STEP, dx / len, dy / len);
}

/** Walk until close to a point (or the step budget runs out). */
function moveTo(world, tx, ty) {
  let n = 0;
  while (Math.hypot(world.state.player.x - tx, world.state.player.y - ty) > 14 && n < MAX_STEPS) {
    stepToward(world, tx, ty);
    n += 1;
  }
}

/** Morning again: full belly and health, no wolves about, the clock set to dawn. */
function refresh(world) {
  const s = world.state;
  s.time = DAY_SECONDS * 0.08;
  s.player.hp = 100;
  s.player.hunger = 100;
  s.over = false;
  s.won = false;
  s.wolves.length = 0;
  s.spawnT = 30;
}

/** Gather `amount` of a resource from the nearest nodes of a kind. */
function gather(world, kind, key, amount) {
  let n = 0;
  while (world.state.inv[key] < amount && n < MAX_STEPS) {
    n += 1;
    const found = world.nearestNode(world.state.player.x, world.state.player.y, kind);
    if (found === null) break;
    const p = world.state.player;
    if (found.d > 56) stepToward(world, found.node.x, found.node.y);
    else {
      // Click the node itself, so the axe chops it even if a wolf is circling.
      world.swing(Math.atan2(found.node.y - p.y, found.node.x - p.x), found.node.x, found.node.y);
      world.step(STEP, 0, 0);
    }
  }
}

/** Stand west of a point and build there, facing east; tries nearby spots until one is free. */
function buildAt(world, kind, index, x, y) {
  const spots = [[x, y], [x + 80, y], [x - 80, y], [x, y + 80], [x, y - 80], [x + 80, y + 80], [x - 80, y - 80]];
  for (const [sx, sy] of spots) {
    const before = world.state.structures.length;
    moveTo(world, sx - 60, sy);
    world.selectBlueprint(index);
    world.step(STEP, 1, 0);
    world.place(kind);
    if (world.state.structures.length > before) return true;
  }
  return false;
}

/** Drop a wolf into the world at a distance and bearing from the player. */
function placeWolf(world, distance, bearing) {
  const p = world.state.player;
  world.state.wolves.push({
    x: p.x + Math.cos(bearing) * distance,
    y: p.y + Math.sin(bearing) * distance,
    hp: 36, maxHp: 36, biteT: 0, wx: p.x, wy: p.y, wanderT: 0, howled: false,
  });
}

/**
 * Set `world` to the named scene (start, day, night or pyre; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'pyre') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, 0, 0);
    return { screen: SCREEN_TITLE };
  }

  if (name === 'day') {
    refresh(world);
    gather(world, 'tree', 'wood', 6);
    refresh(world);
    gather(world, 'bush', 'berry', 4);
    refresh(world);
    gather(world, 'rock', 'stone', 4);
    refresh(world);
    // Stand by a tree, mid-swing, at noon: the chop, the berries and the stone all in the bag.
    const found = world.nearestNode(640, 480, 'tree');
    if (found !== null) {
      moveTo(world, found.node.x, found.node.y + 62);
      world.swing(Math.atan2(found.node.y - world.state.player.y, found.node.x - world.state.player.x));
    }
    world.state.time = DAY_SECONDS * 0.3;
    world.state.floats.push({
      x: world.state.player.x, y: world.state.player.y - 42, text: '+3 wood', color: '#ffd23e', t: 1.3,
    });
    return { screen: SCREEN_PLAY };
  }

  if (name === 'night') {
    refresh(world);
    gather(world, 'tree', 'wood', 5);
    refresh(world);
    gather(world, 'rock', 'stone', 2);
    refresh(world);
    buildAt(world, 'fire', 0, 560, 340);
    refresh(world);
    const fire = world.state.structures.find((s) => s.kind === 'fire');
    if (fire) moveTo(world, fire.x + 44, fire.y + 36);
    world.state.time = DAY_SECONDS * 0.72;
    world.state.player.hp = 78;
    placeWolf(world, 215, -0.5);
    placeWolf(world, 235, 2.4);
    placeWolf(world, 250, 3.6);
    return { screen: SCREEN_PLAY };
  }

  // pyre: a finished camp at dusk — shelter, campfire and the signal pyre, lit.
  refresh(world);
  gather(world, 'tree', 'wood', 26);
  refresh(world);
  gather(world, 'rock', 'stone', 10);
  refresh(world);
  gather(world, 'bush', 'berry', 4);
  refresh(world);
  buildAt(world, 'fire', 0, 520, 350);
  refresh(world);
  buildAt(world, 'shelter', 1, 750, 350);
  refresh(world);
  buildAt(world, 'pyre', 2, 640, 290);
  refresh(world);
  const pyre = world.state.structures.find((s) => s.kind === 'pyre');
  if (pyre) {
    moveTo(world, pyre.x, pyre.y + 70);
    world.interact();
    moveTo(world, 640, 430);
  }
  world.state.time = DAY_SECONDS * 0.52;
  placeWolf(world, 230, -2.2);
  placeWolf(world, 245, 0.6);
  return { screen: SCREEN_PLAY };
}
