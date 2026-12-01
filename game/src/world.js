// Cindergrove's rules and state, with no drawing and no browser in it: the forager,
// the grove's trees, rocks and berry bushes, the wolves, the day and night, hunger
// and health, gathering, building and the signal pyre. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (and play
// sounds) without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns, except the short-lived floating texts.

import {
  BUILD,
  BUILD_ORDER,
  DAY_SECONDS,
  EAT,
  FIELD,
  NODE,
  PLAYER,
  PYRE_LIGHT_WOOD,
  PYRE_WIN_SECONDS,
  WOLF,
} from './config.js';
import { pickInt, pickRange } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_FIRE = 'fire';
export const KIND_SHELTER = 'shelter';
export const KIND_PYRE = 'pyre';

export const EVENT_GATHER = 1;
export const EVENT_HURT = 2;
export const EVENT_WOLF_DOWN = 4;
export const EVENT_BUILT = 8;
export const EVENT_EAT = 16;
export const EVENT_NIGHT = 32;
export const EVENT_DAY = 64;
export const EVENT_WIN = 128;
export const EVENT_OVER = 256;
export const EVENT_RAIN = 512;
export const EVENT_HOWL = 1024;

export const POND = { x: 1055, y: 128, rx: 135, ry: 82 };
const HEARTH = { x: 640, y: 400 };
const NODE_RADIUS = { tree: 22, rock: 20, bush: 18 };
const NODE_HITS = { tree: NODE.treeHits, rock: NODE.rockHits, bush: NODE.bushHits };
const NODE_YIELD = { tree: ['wood', NODE.treeWood], rock: ['stone', NODE.rockStone], bush: ['berry', NODE.bushBerries] };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** 0 at 06:00, 0.25 at noon, 0.5 at 18:00, 0.75 at midnight. */
export function dayFraction(time) {
  return (time % DAY_SECONDS) / DAY_SECONDS;
}

/** Light from 0 (deep night) to 1 (bright day), smooth across dawn and dusk. */
export function daylight(time) {
  const f = dayFraction(time);
  if (f < 0.08) return 0.3 + (0.7 * f) / 0.08;
  if (f < 0.42) return 1;
  if (f < 0.56) return 1 - (0.7 * (f - 0.42)) / 0.14;
  if (f < 0.9) return 0.3;
  return 0.3 + (0.7 * (f - 0.9)) / 0.1;
}

export function isNight(time) {
  return daylight(time) < 0.55;
}

/** "Day 2 · 14:20" — the clock the HUD shows. */
export function clockText(time) {
  const day = 1 + Math.floor(time / DAY_SECONDS);
  const hours = (6 + dayFraction(time) * 24) % 24;
  const hh = Math.floor(hours);
  const mm = Math.floor((hours - hh) * 60 + 1e-6);
  return `Day ${day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function createWorld(random) {
  const player = {
    x: HEARTH.x, y: HEARTH.y + 70, hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
    facing: -Math.PI / 2, swingT: 0, swingAngle: 0, hurtT: 0, moving: false,
  };
  const inv = { wood: 0, stone: 0, berry: 0 };
  const nodes = [];
  const structures = [];
  const wolves = [];
  const floats = [];
  const decor = { tufts: [], flowers: [], patches: [], pebbles: [], fireflies: [] };
  const state = {
    player, inv, nodes, structures, wolves, floats, decor,
    time: 0, day: 1, selected: 0, rain: false, won: false, over: false,
    winT: 0, spawnT: 14, toast: '', toastT: 0,
    stats: { gathered: 0, built: 0, wolvesDown: 0, eaten: 0 },
  };

  function scatter(count, margin, avoidPond) {
    const spots = [];
    let guard = 0;
    while (spots.length < count && guard < count * 40) {
      guard += 1;
      const x = pickRange(random, margin, FIELD.width - margin);
      const y = pickRange(random, margin, FIELD.height - margin);
      if (avoidPond && ((x - POND.x) / (POND.rx + 40)) ** 2 + ((y - POND.y) / (POND.ry + 40)) ** 2 < 1) continue;
      if (dist(x, y, HEARTH.x, HEARTH.y) < 110) continue;
      if (spots.some((s) => dist(s.x, s.y, x, y) < 64)) continue;
      spots.push({ x, y });
    }
    return spots;
  }

  function reset() {
    player.x = HEARTH.x;
    player.y = HEARTH.y + 70;
    player.hp = PLAYER.maxHp;
    player.hunger = PLAYER.maxHunger;
    player.facing = -Math.PI / 2;
    player.swingT = 0;
    player.hurtT = 0;
    player.moving = false;
    inv.wood = 0;
    inv.stone = 0;
    inv.berry = 0;
    nodes.length = 0;
    structures.length = 0;
    wolves.length = 0;
    floats.length = 0;
    state.time = DAY_SECONDS * 0.06;
    state.day = 1;
    state.selected = 0;
    state.rain = false;
    state.won = false;
    state.over = false;
    state.winT = 0;
    state.spawnT = 14;
    state.toast = '';
    state.toastT = 0;
    state.stats.gathered = 0;
    state.stats.built = 0;
    state.stats.wolvesDown = 0;
    state.stats.eaten = 0;

    const trees = scatter(9, 70, true);
    const pines = scatter(6, 70, true);
    for (const s of trees) nodes.push({ kind: KIND_TREE, pine: false, x: s.x, y: s.y, hp: NODE_HITS.tree, maxHp: NODE_HITS.tree, stripped: false, regrow: 0, sway: random() * 6.28 });
    for (const s of pines) nodes.push({ kind: KIND_TREE, pine: true, x: s.x, y: s.y, hp: NODE_HITS.tree, maxHp: NODE_HITS.tree, stripped: false, regrow: 0, sway: random() * 6.28 });
    for (const s of scatter(8, 70, true)) nodes.push({ kind: KIND_ROCK, x: s.x, y: s.y, hp: NODE_HITS.rock, maxHp: NODE_HITS.rock, stripped: false, regrow: 0, sway: 0 });
    for (const s of scatter(7, 70, true)) nodes.push({ kind: KIND_BUSH, x: s.x, y: s.y, hp: NODE_HITS.bush, maxHp: NODE_HITS.bush, stripped: false, regrow: 0, sway: random() * 6.28 });

    decor.tufts = scatter(64, 30, true).map((s) => ({ ...s, kind: pickInt(random, 3) }));
    decor.flowers = scatter(22, 40, true).map((s) => ({ ...s, kind: pickInt(random, 3) }));
    decor.patches = scatter(8, 90, true).map((s) => ({ ...s, r: pickRange(random, 34, 70) }));
    decor.pebbles = scatter(18, 40, true);
    decor.fireflies = [];
    for (let i = 0; i < 26; i += 1) decor.fireflies.push({ x: random() * FIELD.width, y: random() * FIELD.height, phase: random() * 6.28, speed: 0.4 + random() * 0.8 });
  }

  function say(text, seconds) {
    state.toast = text;
    state.toastT = seconds;
  }

  function float(x, y, text, color) {
    if (floats.length > 24) floats.shift();
    floats.push({ x, y, text, color, t: 1.3 });
  }

  function nearestNode(x, y, kind) {
    let best = null;
    let bestD = Infinity;
    for (const node of nodes) {
      if (node.stripped || (kind && node.kind !== kind)) continue;
      const d = dist(x, y, node.x, node.y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best === null ? null : { node: best, d: bestD };
  }

  function nearestStructure(x, y, kind) {
    let best = null;
    let bestD = Infinity;
    for (const s of structures) {
      if (kind && s.kind !== kind) continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best === null ? null : { structure: best, d: bestD };
  }

  function nearFire(x, y, radius) {
    for (const s of structures) {
      if (s.kind === KIND_FIRE && s.lit && dist(x, y, s.x, s.y) < radius) return s;
    }
    return null;
  }

  function nearShelter(x, y) {
    for (const s of structures) {
      if (s.kind === KIND_SHELTER && dist(x, y, s.x, s.y) < 110) return s;
    }
    return null;
  }

  function angleTo(ax, ay, bx, by) {
    return Math.atan2(by - ay, bx - ax);
  }

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }

  /** The axe swing: hits the nearest node or wolf inside the arc in front of the
   * player — or, when a click names its target (`tx, ty`), the node or wolf nearest
   * that point, if the player can reach it: clicking a tree chops that tree. */
  function swing(angle, tx, ty) {
    if (player.swingT > 0 || state.over || state.won) return 0;
    player.swingT = 0.28;
    player.swingAngle = angle;
    player.facing = angle;
    let events = 0;
    let targetNode = null;
    let targetWolf = null;
    if (tx !== undefined) {
      let bestClick = Infinity;
      for (const node of nodes) {
        if (node.stripped) continue;
        const dClick = dist(tx, ty, node.x, node.y);
        const dPlayer = dist(player.x, player.y, node.x, node.y);
        if (dClick < 48 && dPlayer < PLAYER.swingRange + NODE_RADIUS[node.kind] && dClick < bestClick) {
          bestClick = dClick;
          targetNode = node;
        }
      }
      for (const wolf of wolves) {
        if (wolf.hp <= 0) continue;
        const dClick = dist(tx, ty, wolf.x, wolf.y);
        const dPlayer = dist(player.x, player.y, wolf.x, wolf.y);
        if (dClick < 44 && dPlayer < PLAYER.swingRange + WOLF.radius && dClick < bestClick) {
          bestClick = dClick;
          targetNode = null;
          targetWolf = wolf;
        }
      }
    }
    if (targetNode === null && targetWolf === null) {
      // No clicked target: the nearest node or wolf inside the arc, whichever is closer.
      const nodeHit = nearestNode(player.x, player.y, null);
      let nodeD = Infinity;
      if (nodeHit !== null && nodeHit.d < PLAYER.swingRange + NODE_RADIUS[nodeHit.node.kind]
        && angleDiff(angle, angleTo(player.x, player.y, nodeHit.node.x, nodeHit.node.y)) < PLAYER.swingArc) {
        nodeD = nodeHit.d;
        targetNode = nodeHit.node;
      }
      for (const wolf of wolves) {
        if (wolf.hp <= 0) continue;
        const d = dist(player.x, player.y, wolf.x, wolf.y);
        if (d < PLAYER.swingRange + WOLF.radius
          && angleDiff(angle, angleTo(player.x, player.y, wolf.x, wolf.y)) < PLAYER.swingArc && d < nodeD) {
          targetNode = null;
          targetWolf = wolf;
        }
      }
    }
    if (targetNode !== null) {
      const node = targetNode;
      node.hp -= 1;
      float(node.x, node.y - 26, node.hp > 0 ? '…' : '✓', '#f2ead8');
      if (node.hp <= 0) {
        const [key, amount] = NODE_YIELD[node.kind];
        inv[key] += amount;
        state.stats.gathered += amount;
        node.stripped = true;
        node.regrow = NODE.regrowSeconds;
        float(node.x, node.y - 34, `+${amount} ${key}`, '#ffd23e');
        events |= EVENT_GATHER;
      }
      return events;
    }
    if (targetWolf !== null) {
      targetWolf.hp -= PLAYER.swingDamage;
      targetWolf.x += Math.cos(angle) * 14;
      targetWolf.y += Math.sin(angle) * 14;
      float(targetWolf.x, targetWolf.y - 24, `-${PLAYER.swingDamage}`, '#ff8a7a');
      if (targetWolf.hp <= 0) {
        state.stats.wolvesDown += 1;
        float(targetWolf.x, targetWolf.y - 34, 'Wolf driven off!', '#ffd23e');
        events |= EVENT_WOLF_DOWN;
      }
      return events;
    }
    return events;
  }

  /** Context action: light the signal pyre, otherwise eat a berry. */
  function interact() {
    if (state.over || state.won) return 0;
    const pyre = nearestStructure(player.x, player.y, KIND_PYRE);
    if (pyre !== null && pyre.d < 78 && !pyre.structure.lit) {
      if (inv.wood < PYRE_LIGHT_WOOD) {
        say(`The pyre needs ${PYRE_LIGHT_WOOD} wood to light.`, 2.5);
        return 0;
      }
      inv.wood -= PYRE_LIGHT_WOOD;
      pyre.structure.lit = true;
      state.winT = 0;
      say('The pyre catches! Smoke climbs into the sky…', 3);
      return EVENT_BUILT;
    }
    if (inv.berry > 0) {
      inv.berry -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + EAT.hunger);
      player.hp = Math.min(PLAYER.maxHp, player.hp + EAT.health);
      state.stats.eaten += 1;
      float(player.x, player.y - 30, `+${EAT.hunger} hunger`, '#ffb02e');
      return EVENT_EAT;
    }
    say('Nothing to eat — gather berries from the bushes.', 2.5);
    return 0;
  }

  function canAfford(kind) {
    const cost = BUILD[kind];
    return inv.wood >= cost.wood && inv.stone >= cost.stone;
  }

  /** Place the selected blueprint in front of the player, if the spot is free. */
  function place(kind) {
    if (state.over || state.won) return 0;
    const cost = BUILD[kind];
    if (!canAfford(kind)) {
      say(`Need ${cost.wood} wood and ${cost.stone} stone for the ${cost.name}.`, 2.5);
      return 0;
    }
    const x = Math.round((player.x + Math.cos(player.facing) * 52) / 8) * 8;
    const y = Math.round((player.y + Math.sin(player.facing) * 52) / 8) * 8;
    if (x < 50 || x > FIELD.width - 50 || y < 50 || y > FIELD.height - 50) {
      say('Too close to the edge of the grove.', 2);
      return 0;
    }
    if (((x - POND.x) / POND.rx) ** 2 + ((y - POND.y) / POND.ry) ** 2 < 1.2) {
      say('Too wet to build there.', 2);
      return 0;
    }
    for (const node of nodes) {
      if (!node.stripped && dist(x, y, node.x, node.y) < 52) {
        say('Something is already growing there.', 2);
        return 0;
      }
    }
    for (const s of structures) {
      if (dist(x, y, s.x, s.y) < 64) {
        say('Too close to another building.', 2);
        return 0;
      }
    }
    inv.wood -= cost.wood;
    inv.stone -= cost.stone;
    structures.push({ kind, x, y, lit: kind === KIND_FIRE, flame: random() * 6.28 });
    state.stats.built += 1;
    float(x, y - 30, `${cost.name} built!`, '#ffd23e');
    if (kind === KIND_PYRE) say('The pyre stands ready. Light it with E — it takes 3 wood.', 3.5);
    return EVENT_BUILT;
  }

  function spawnWolf() {
    const edge = pickInt(random, 4);
    let x = 0;
    let y = 0;
    if (edge === 0) { x = pickRange(random, 40, FIELD.width - 40); y = 30; }
    else if (edge === 1) { x = pickRange(random, 40, FIELD.width - 40); y = FIELD.height - 30; }
    else if (edge === 2) { x = 30; y = pickRange(random, 40, FIELD.height - 40); }
    else { x = FIELD.width - 30; y = pickRange(random, 40, FIELD.height - 40); }
    if (dist(x, y, player.x, player.y) < 320) return;
    wolves.push({
      x, y, hp: WOLF.maxHp, maxHp: WOLF.maxHp,
      biteT: 0, wx: x, wy: y, wanderT: 0, howled: false,
    });
  }

  function pushOutOf(x, y, cx, cy, radius) {
    const d = dist(x, y, cx, cy);
    if (d < radius && d > 0.01) {
      const push = (radius - d) / d;
      return { x: x + (x - cx) * push, y: y + (y - cy) * push };
    }
    return { x, y };
  }

  /** One fixed step. `mx, my` is the movement direction (-1..1 each). With `harmless`
   * set (the title screen's backdrop) the world moves but nothing can hurt the
   * player and nothing starves: the grove stays lively behind the title. Returns event flags. */
  function step(dt, mx, my, harmless) {
    let events = 0;
    const wasNight = isNight(state.time);
    const wasDay = state.day;
    state.time += dt;
    state.day = 1 + Math.floor(state.time / DAY_SECONDS);
    if (state.day !== wasDay) {
      state.rain = random() < 0.25;
      if (state.rain) {
        say('Rain rolls in over the grove.', 3);
        events |= EVENT_RAIN;
      }
    }
    if (isNight(state.time) && !wasNight) {
      say('Night falls — the wolves are coming.', 3.5);
      events |= EVENT_NIGHT | EVENT_HOWL;
    } else if (!isNight(state.time) && wasNight) {
      say('Dawn breaks over the grove.', 3);
      events |= EVENT_DAY;
    }
    if (state.toastT > 0) state.toastT -= dt;

    // The lit pyre counts down to rescue.
    const pyre = structures.find((s) => s.kind === KIND_PYRE && s.lit);
    if (pyre && !state.won) {
      state.winT += dt;
      if (state.winT >= PYRE_WIN_SECONDS) {
        state.won = true;
        events |= EVENT_WIN;
        return events;
      }
    }
    if (state.over || state.won) return events;

    // Movement.
    const len = Math.hypot(mx, my);
    player.moving = len > 0.1;
    if (player.moving) {
      const nx = player.x + (mx / Math.max(1, len)) * PLAYER.speed * dt;
      const ny = player.y + (my / Math.max(1, len)) * PLAYER.speed * dt;
      player.x = Math.min(FIELD.width - 26, Math.max(26, nx));
      player.y = Math.min(FIELD.height - 26, Math.max(26, ny));
      player.facing = Math.atan2(my, mx);
    }
    // Keep the player out of the pond, the nodes and the structures.
    const pondPush = ((player.x - POND.x) / (POND.rx - 6)) ** 2 + ((player.y - POND.y) / (POND.ry - 6)) ** 2;
    if (pondPush < 1) {
      const a = Math.atan2(player.y - POND.y, player.x - POND.x);
      player.x = POND.x + Math.cos(a) * (POND.rx - 4);
      player.y = POND.y + Math.sin(a) * (POND.ry - 4);
    }
    for (const node of nodes) {
      if (node.stripped) continue;
      const fixed = pushOutOf(player.x, player.y, node.x, node.y, NODE_RADIUS[node.kind] + PLAYER.radius - 6);
      player.x = fixed.x;
      player.y = fixed.y;
    }
    for (const s of structures) {
      const fixed = pushOutOf(player.x, player.y, s.x, s.y, 26 + PLAYER.radius - 6);
      player.x = fixed.x;
      player.y = fixed.y;
    }
    if (player.swingT > 0) player.swingT -= dt;
    if (player.hurtT > 0) player.hurtT -= dt;

    // Hunger and health (skipped behind the title screen).
    if (!harmless) {
      const sheltered = nearShelter(player.x, player.y) !== null;
      player.hunger -= PLAYER.hungerDrain * (sheltered ? 0.5 : 1) * dt;
      if (player.hunger <= 0) {
        player.hunger = 0;
        player.hp -= PLAYER.starveHurt * dt;
      }
      const fire = nearFire(player.x, player.y, 135);
      if (fire) player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.firesideHeal * dt);
      else if (sheltered) player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.shelterHeal * dt);
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        events |= EVENT_OVER;
        return events;
      }
    }

    // Nodes grow back.
    for (const node of nodes) {
      if (!node.stripped) continue;
      node.regrow -= dt;
      if (node.regrow <= 0) {
        node.stripped = false;
        node.hp = node.maxHp;
      }
    }

    // Wolves: spawn, hunt, bite, keep out of the firelight.
    const night = isNight(state.time);
    state.spawnT -= dt;
    const cap = night ? WOLF.nightMax : WOLF.dayMax;
    if (state.spawnT <= 0) {
      state.spawnT = night ? WOLF.nightSpawnEvery : WOLF.daySpawnEvery;
      if (wolves.filter((w) => w.hp > 0).length < cap) spawnWolf();
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const wolf = wolves[i];
      if (wolf.hp <= 0) {
        wolves.splice(i, 1);
        continue;
      }
      if (wolf.biteT > 0) wolf.biteT -= dt;
      const dPlayer = dist(wolf.x, wolf.y, player.x, player.y);
      const fireNear = nearFire(wolf.x, wolf.y, WOLF.fireKeepOut);
      const speed = night ? WOLF.nightSpeed : WOLF.daySpeed;
      let tx = wolf.x;
      let ty = wolf.y;
      if (fireNear) {
        const a = Math.atan2(wolf.y - fireNear.y, wolf.x - fireNear.x);
        tx = wolf.x + Math.cos(a) * 100;
        ty = wolf.y + Math.sin(a) * 100;
      } else if (dPlayer < WOLF.huntRange || night) {
        tx = player.x;
        ty = player.y;
      } else {
        wolf.wanderT -= dt;
        if (wolf.wanderT <= 0) {
          wolf.wanderT = 2 + random() * 3;
          wolf.wx = Math.min(FIELD.width - 40, Math.max(40, wolf.x + pickRange(random, -160, 160)));
          wolf.wy = Math.min(FIELD.height - 40, Math.max(40, wolf.y + pickRange(random, -160, 160)));
        }
        tx = wolf.wx;
        ty = wolf.wy;
      }
      const d = dist(wolf.x, wolf.y, tx, ty);
      if (d > 4) {
        wolf.x += ((tx - wolf.x) / d) * speed * dt;
        wolf.y += ((ty - wolf.y) / d) * speed * dt;
      }
      // Wolves keep their distance from each other.
      for (const other of wolves) {
        if (other === wolf || other.hp <= 0) continue;
        const fixed = pushOutOf(wolf.x, wolf.y, other.x, other.y, WOLF.radius * 2 - 4);
        wolf.x = fixed.x;
        wolf.y = fixed.y;
      }
      if (dPlayer < PLAYER.radius + WOLF.radius + 4 && wolf.biteT <= 0 && player.hurtT <= 0 && !harmless) {
        player.hp -= WOLF.biteDamage;
        player.hurtT = PLAYER.hurtCooldown;
        wolf.biteT = WOLF.biteCooldown;
        const a = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        player.x = Math.min(FIELD.width - 26, Math.max(26, player.x + Math.cos(a) * 22));
        player.y = Math.min(FIELD.height - 26, Math.max(26, player.y + Math.sin(a) * 22));
        float(player.x, player.y - 30, `-${WOLF.biteDamage}`, '#ff8a7a');
        events |= EVENT_HURT;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          events |= EVENT_OVER;
          return events;
        }
      }
    }

    // Floating texts rise and fade.
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      floats[i].t -= dt;
      floats[i].y -= 22 * dt;
      if (floats[i].t <= 0) floats.splice(i, 1);
    }
    return events;
  }

  function score() {
    return state.day * 100 + state.stats.gathered * 5 + state.stats.built * 25
      + state.stats.wolvesDown * 10 + (state.won ? 200 : 0);
  }

  reset();
  return {
    state, reset, step, swing, interact, place, canAfford,
    nearestNode, nearestStructure, nearFire, nearShelter, score,
    selectBlueprint(index) { state.selected = index; },
    pond() { return POND; },
    hearth() { return HEARTH; },
  };
}
