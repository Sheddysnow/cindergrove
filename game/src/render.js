// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 grove is scaled to fit the window and centred, the margin filled with
// the backdrop colour. Everything is drawn from shapes — no images, no fonts
// from the network. The static ground is painted once per world onto an offscreen
// canvas and blitted each frame, so a frame allocates nothing.
import {
  BUILD,
  BUILD_ORDER,
  FIELD,
  FONT,
  PALETTE,
  PLAYER,
} from './config.js';
import {
  KIND_BUSH,
  KIND_FIRE,
  KIND_PYRE,
  KIND_ROCK,
  KIND_SHELTER,
  KIND_TREE,
  POND,
  clockText,
  dayFraction,
  daylight,
  isNight,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let ground = null;
  let groundDecor = null;
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function ellipse(x, y, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function buildGround(state) {
    ground = document.createElement('canvas');
    ground.width = FIELD.width;
    ground.height = FIELD.height;
    const g = ground.getContext('2d');
    g.fillStyle = PALETTE.grass;
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mottled grass: soft darker and lighter patches (by index, so a staged scene is identical every time).
    state.decor.patches.forEach((p, i) => {
      g.fillStyle = i % 2 === 0 ? PALETTE.grassDark : PALETTE.grassLight;
      g.globalAlpha = 0.5;
      g.beginPath();
      g.ellipse(p.x, p.y, p.r, p.r * 0.62, 0, 0, Math.PI * 2);
      g.fill();
    });
    g.globalAlpha = 1;
    // Dirt path from the old hearth to the pond.
    g.strokeStyle = PALETTE.dirt;
    g.lineWidth = 26;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(640, 400);
    g.quadraticCurveTo(820, 330, 1010, 210);
    g.stroke();
    g.strokeStyle = PALETTE.dirtDark;
    g.lineWidth = 18;
    g.beginPath();
    g.moveTo(640, 400);
    g.quadraticCurveTo(820, 330, 1010, 210);
    g.stroke();
    // Grass tufts and pebbles.
    for (const t of state.decor.tufts) {
      g.strokeStyle = t.kind === 0 ? PALETTE.grassDark : PALETTE.grassLight;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(t.x - 4, t.y);
      g.lineTo(t.x - 6, t.y - 8);
      g.moveTo(t.x, t.y);
      g.lineTo(t.x, t.y - 10);
      g.moveTo(t.x + 4, t.y);
      g.lineTo(t.x + 6, t.y - 8);
      g.stroke();
    }
    for (const p of state.decor.pebbles) {
      g.fillStyle = PALETTE.rockDark;
      g.beginPath();
      g.ellipse(p.x, p.y, 4, 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Flowers.
    const petals = [PALETTE.flower, '#e88bb0', '#f2f2f2'];
    for (const f of state.decor.flowers) {
      g.fillStyle = petals[f.kind];
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4, 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#e8963c';
      g.beginPath();
      g.arc(f.x, f.y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    // The old hearth: a ring of stones where the forager woke.
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      g.fillStyle = PALETTE.rockDark;
      g.beginPath();
      g.arc(640 + Math.cos(a) * 26, 400 + Math.sin(a) * 26, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = PALETTE.rock;
      g.beginPath();
      g.arc(640 + Math.cos(a) * 26 - 2, 400 + Math.sin(a) * 26 - 2, 4, 0, Math.PI * 2);
      g.fill();
    }
    groundDecor = state.decor.tufts;
  }

  function drawPond(pond) {
    ellipse(pond.x, pond.y, pond.rx, pond.ry, PALETTE.pondDeep);
    ellipse(pond.x - 8, pond.y - 6, pond.rx - 16, pond.ry - 14, PALETTE.pond);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(pond.x - 20, pond.y - 12, 46, 12, -0.3, 0, Math.PI * 2);
    context.stroke();
    // Reeds at the pond's edge.
    context.strokeStyle = PALETTE.grassDark;
    context.lineWidth = 3;
    for (let i = 0; i < 7; i += 1) {
      const a = Math.PI * (0.15 + i * 0.11);
      const x = pond.x + Math.cos(a) * pond.rx * 0.96;
      const y = pond.y + Math.sin(a) * pond.ry * 0.96;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 3, y - 22);
      context.stroke();
    }
  }

  function drawNode(node, time) {
    const sway = Math.sin(time * 0.9 + node.sway) * 2;
    if (node.kind === KIND_TREE) {
      if (node.stripped) {
        circle(node.x, node.y, 12, PALETTE.trunk);
        circle(node.x, node.y, 8, '#8a6b48');
        return;
      }
      context.fillStyle = PALETTE.trunk;
      context.fillRect(node.x - 6, node.y - 6, 12, 26);
      if (node.pine) {
        context.fillStyle = PALETTE.pineDark;
        context.beginPath();
        context.moveTo(node.x - 30 + sway, node.y - 2);
        context.lineTo(node.x + sway, node.y - 78);
        context.lineTo(node.x + 30 + sway, node.y - 2);
        context.closePath();
        context.fill();
        context.fillStyle = PALETTE.pine;
        context.beginPath();
        context.moveTo(node.x - 24 + sway, node.y - 22);
        context.lineTo(node.x + sway, node.y - 92);
        context.lineTo(node.x + 24 + sway, node.y - 22);
        context.closePath();
        context.fill();
      } else {
        circle(node.x - 16 + sway, node.y - 34, 20, PALETTE.oakDark);
        circle(node.x + 16 + sway, node.y - 34, 20, PALETTE.oakDark);
        circle(node.x + sway, node.y - 48, 26, PALETTE.oak);
        circle(node.x - 12 + sway, node.y - 40, 14, PALETTE.oak);
      }
      // Hit flash: a pale ring while the tree is being chopped.
      if (node.hp < node.maxHp) {
        context.strokeStyle = 'rgba(255,255,255,0.7)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(node.x, node.y - 30, 30 + (node.maxHp - node.hp) * 2, 0, Math.PI * 2);
        context.stroke();
      }
    } else if (node.kind === KIND_ROCK) {
      if (node.stripped) {
        ellipse(node.x, node.y + 4, 14, 7, PALETTE.rockDark);
        return;
      }
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(node.x - 22, node.y + 10);
      context.lineTo(node.x - 12, node.y - 16);
      context.lineTo(node.x + 10, node.y - 20);
      context.lineTo(node.x + 22, node.y + 8);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(node.x - 16, node.y + 6);
      context.lineTo(node.x - 10, node.y - 12);
      context.lineTo(node.x + 8, node.y - 14);
      context.lineTo(node.x + 16, node.y + 4);
      context.closePath();
      context.fill();
      if (node.hp < node.maxHp) {
        context.strokeStyle = 'rgba(255,255,255,0.7)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(node.x, node.y - 4, 26, 0, Math.PI * 2);
        context.stroke();
      }
    } else {
      // Berry bush.
      if (node.stripped) {
        context.strokeStyle = '#5a4632';
        context.lineWidth = 3;
        for (let i = -2; i <= 2; i += 1) {
          context.beginPath();
          context.moveTo(node.x + i * 6, node.y + 6);
          context.lineTo(node.x + i * 8, node.y - 12);
          context.stroke();
        }
        return;
      }
      circle(node.x - 10, node.y - 4, 13, PALETTE.bush);
      circle(node.x + 10, node.y - 6, 14, PALETTE.bush);
      circle(node.x, node.y - 12, 15, '#4a8a42');
      const berries = [[-12, -8], [4, -16], [12, -2], [-2, -4], [16, -10]];
      for (const [bx, by] of berries) circle(node.x + bx + sway * 0.4, node.y + by, 3.4, PALETTE.berry);
    }
  }

  function drawFlame(x, y, size, time, seed) {
    const flick = Math.sin(time * 11 + seed) * 0.18 + Math.sin(time * 23 + seed * 2) * 0.1;
    const h = size * (1 + flick);
    context.fillStyle = PALETTE.fireOuter;
    context.beginPath();
    context.moveTo(x - size * 0.55, y);
    context.quadraticCurveTo(x - size * 0.5, y - h * 0.7, x, y - h);
    context.quadraticCurveTo(x + size * 0.5, y - h * 0.7, x + size * 0.55, y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.moveTo(x - size * 0.3, y);
    context.quadraticCurveTo(x - size * 0.28, y - h * 0.55, x, y - h * 0.72);
    context.quadraticCurveTo(x + size * 0.28, y - h * 0.55, x + size * 0.3, y);
    context.closePath();
    context.fill();
  }

  function drawStructure(s, time) {
    if (s.kind === KIND_FIRE) {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        circle(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 12, 6, PALETTE.rockDark);
      }
      context.strokeStyle = '#5a3a22';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(s.x - 12, s.y + 4);
      context.lineTo(s.x + 12, s.y - 2);
      context.moveTo(s.x + 12, s.y + 4);
      context.lineTo(s.x - 12, s.y - 2);
      context.stroke();
      drawFlame(s.x, s.y + 2, 15, time, s.flame);
    } else if (s.kind === KIND_SHELTER) {
      context.fillStyle = '#7a5a34';
      context.beginPath();
      context.moveTo(s.x - 34, s.y + 14);
      context.lineTo(s.x - 6, s.y - 34);
      context.lineTo(s.x + 30, s.y + 14);
      context.closePath();
      context.fill();
      context.fillStyle = '#a87c46';
      context.beginPath();
      context.moveTo(s.x - 28, s.y + 12);
      context.lineTo(s.x - 6, s.y - 26);
      context.lineTo(s.x + 24, s.y + 12);
      context.closePath();
      context.fill();
      context.fillStyle = '#5d8a3c';
      context.beginPath();
      context.moveTo(s.x - 30, s.y + 12);
      context.lineTo(s.x - 6, s.y - 30);
      context.lineTo(s.x + 26, s.y + 12);
      context.closePath();
      context.fill();
      circle(s.x - 2, s.y + 2, 5, '#e8b98a');
    } else if (s.kind === KIND_PYRE) {
      context.strokeStyle = '#4a2f1c';
      context.lineWidth = 7;
      for (let i = -2; i <= 2; i += 1) {
        context.beginPath();
        context.moveTo(s.x - 22, s.y + 10 - i * 4);
        context.lineTo(s.x + 22, s.y + 10 - i * 4 - 14);
        context.stroke();
      }
      context.strokeStyle = '#6b4a2e';
      context.lineWidth = 5;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(s.x + i * 14, s.y + 12);
        context.lineTo(s.x + i * 14 + 8, s.y - 30);
        context.stroke();
      }
      if (s.lit) {
        drawFlame(s.x, s.y - 26, 26, time, s.flame);
        // Smoke rising from the lit pyre.
        for (let i = 0; i < 4; i += 1) {
          const rise = ((time * 22 + i * 26) % 110);
          context.globalAlpha = Math.max(0, 0.5 - rise / 220);
          circle(s.x + Math.sin(time + i * 2) * 8 - rise * 0.12, s.y - 46 - rise, 9 + rise * 0.12, PALETTE.smoke);
        }
        context.globalAlpha = 1;
      } else {
        text('E', s.x, s.y - 44, 20, PALETTE.text, 'center');
      }
    }
  }

  function drawWolf(wolf, time, night) {
    const moving = Math.sin(time * 9 + wolf.x) * 2;
    ellipse(wolf.x, wolf.y + 10, 18, 6, 'rgba(0,0,0,0.3)');
    context.fillStyle = PALETTE.wolfDark;
    // Tail.
    context.beginPath();
    context.moveTo(wolf.x - 16, wolf.y - 2);
    context.lineTo(wolf.x - 30, wolf.y - 10 + moving);
    context.lineTo(wolf.x - 28, wolf.y + 2);
    context.closePath();
    context.fill();
    // Body and head.
    ellipse(wolf.x, wolf.y, 20, 11, PALETTE.wolf);
    circle(wolf.x + 18, wolf.y - 6, 10, PALETTE.wolf);
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + 12, wolf.y - 14);
    context.lineTo(wolf.x + 14, wolf.y - 24);
    context.lineTo(wolf.x + 19, wolf.y - 14);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(wolf.x + 20, wolf.y - 14);
    context.lineTo(wolf.x + 23, wolf.y - 24);
    context.lineTo(wolf.x + 27, wolf.y - 13);
    context.closePath();
    context.fill();
    // Snout.
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(wolf.x + 24, wolf.y - 8);
    context.lineTo(wolf.x + 32, wolf.y - 3);
    context.lineTo(wolf.x + 24, wolf.y + 1);
    context.closePath();
    context.fill();
    // Eyes glow at night.
    circle(wolf.x + 20, wolf.y - 8, night ? 2.6 : 1.8, PALETTE.wolfEye);
    circle(wolf.x + 25, wolf.y - 8, night ? 2.6 : 1.8, PALETTE.wolfEye);
    // Legs.
    context.fillStyle = PALETTE.wolfDark;
    context.fillRect(wolf.x - 12, wolf.y + 6, 4, 8 + moving * 0.4);
    context.fillRect(wolf.x + 8, wolf.y + 6, 4, 8 - moving * 0.4);
    // Health bar when hurt.
    if (wolf.hp < wolf.maxHp) {
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(wolf.x - 18, wolf.y - 34, 36, 6);
      context.fillStyle = PALETTE.hp;
      context.fillRect(wolf.x - 17, wolf.y - 33, 34 * (wolf.hp / wolf.maxHp), 4);
    }
  }

  function drawPlayer(player, time) {
    const bob = player.moving ? Math.sin(time * 11) * 2 : 0;
    ellipse(player.x, player.y + 13, 15, 5, 'rgba(0,0,0,0.3)');
    const blink = player.hurtT > 0 && Math.floor(time * 12) % 2 === 0;
    // Cloak: a hooded triangle with a warm hem.
    context.fillStyle = blink ? '#e86a5a' : PALETTE.playerCloakDark;
    context.beginPath();
    context.moveTo(player.x - 13, player.y + 12 + bob);
    context.quadraticCurveTo(player.x - 15, player.y - 6, player.x, player.y - 18 + bob);
    context.quadraticCurveTo(player.x + 15, player.y - 6, player.x + 13, player.y + 12 + bob);
    context.closePath();
    context.fill();
    context.fillStyle = blink ? '#e86a5a' : PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(player.x - 10, player.y + 10 + bob);
    context.quadraticCurveTo(player.x - 11, player.y - 4, player.x, player.y - 14 + bob);
    context.quadraticCurveTo(player.x + 11, player.y - 4, player.x + 10, player.y + 10 + bob);
    context.closePath();
    context.fill();
    // Hood and face.
    circle(player.x, player.y - 12 + bob, 8, PALETTE.playerHood);
    circle(player.x, player.y - 10 + bob, 5.5, PALETTE.playerSkin);
    // The lantern, swinging at the player's side.
    const lx = player.x + Math.cos(player.facing + 1.2) * 16;
    const ly = player.y + 2 + bob + Math.sin(time * 2.4) * 1.5;
    context.strokeStyle = '#5a3a22';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(player.x + Math.cos(player.facing + 1.2) * 10, player.y + bob);
    context.lineTo(lx, ly);
    context.stroke();
    circle(lx, ly, 4.5, '#3a2a18');
    circle(lx, ly, 3, '#ffd23e');
    // Axe swing arc.
    if (player.swingT > 0) {
      const p = 1 - player.swingT / 0.28;
      const a0 = player.swingAngle - 1.1 + p * 2.2;
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(player.x, player.y, 44, a0 - 0.4, a0 + 0.4);
      context.stroke();
      const hx = player.x + Math.cos(a0) * 46;
      const hy = player.y + Math.sin(a0) * 46;
      context.strokeStyle = '#6b4a2e';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(hx, hy);
      context.stroke();
      context.fillStyle = '#c8ccd2';
      context.beginPath();
      context.arc(hx, hy, 7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function bar(x, y, w, h, fraction, color, label, value) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, fraction))), h - 4);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(label, x + 8, y + h / 2 + 1, 15, '#ffffff', 'left', 'middle');
    text(value, x + w - 8, y + h / 2 + 1, 15, '#ffffff', 'right', 'middle');
  }

  function drawHud(state, score) {
    const p = state.player;
    // Top-left: health and hunger.
    context.fillStyle = PALETTE.panel;
    context.fillRect(14, 12, 300, 86);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(14, 12, 300, 86);
    circle(34, 36, 8, PALETTE.hp);
    bar(48, 22, 250, 26, p.hp / PLAYER.maxHp, PALETTE.hp, '♥ Health', `${Math.ceil(p.hp)}`);
    circle(34, 74, 8, PALETTE.hunger);
    bar(48, 60, 250, 26, p.hunger / PLAYER.maxHunger, PALETTE.hunger, '◆ Hunger', `${Math.ceil(p.hunger)}`);

    // Top-centre: the clock, with the sun or moon tucked at the panel's left so it never sits on the text.
    const f = dayFraction(state.time);
    const night = isNight(state.time);
    context.fillStyle = PALETTE.panel;
    context.fillRect(FIELD.width / 2 - 150, 12, 300, 52);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(FIELD.width / 2 - 150, 12, 300, 52);
    const orbX = FIELD.width / 2 - 126;
    const orbY = 38;
    if (!night) {
      circle(orbX, orbY, 11, '#ffd23e');
      circle(orbX, orbY, 15, 'rgba(255,210,62,0.3)');
    } else {
      circle(orbX, orbY, 10, '#e8e4d2');
      circle(orbX - 4, orbY - 2, 8, PALETTE.panel);
    }
    text(clockText(state.time), FIELD.width / 2 + 16, 46, 24, PALETTE.text, 'center');
    if (state.rain) text('☂ rain', FIELD.width / 2 + 118, 46, 16, '#9fc4e8', 'center');

    // Top-right: score and wolves driven off.
    context.fillStyle = PALETTE.panel;
    context.fillRect(FIELD.width - 214, 12, 200, 86);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(FIELD.width - 214, 12, 200, 86);
    text('Score', FIELD.width - 196, 38, 15, PALETTE.muted, 'left');
    text(String(score), FIELD.width - 32, 40, 26, PALETTE.text, 'right');
    text('Wolves driven off', FIELD.width - 196, 78, 15, PALETTE.muted, 'left');
    text(String(state.stats.wolvesDown), FIELD.width - 32, 80, 24, PALETTE.text, 'right');

    // Bottom-centre: inventory and the build bar.
    const inv = state.inv;
    const slots = [
      { key: 'wood', label: 'Wood', color: '#a87c46' },
      { key: 'stone', label: 'Stone', color: '#8d9299' },
      { key: 'berry', label: 'Berry', color: PALETTE.berry },
    ];
    const slotW = 104;
    const invX = FIELD.width / 2 - (slots.length * slotW + (BUILD_ORDER.length * 148) + 30) / 2;
    let x = invX;
    for (const slot of slots) {
      context.fillStyle = PALETTE.panel;
      context.fillRect(x, FIELD.height - 64, slotW - 8, 50);
      context.strokeStyle = PALETTE.panelEdge;
      context.strokeRect(x, FIELD.height - 64, slotW - 8, 50);
      circle(x + 18, FIELD.height - 50, 8, slot.color);
      text(slot.label, x + 32, FIELD.height - 44, 14, PALETTE.muted, 'left');
      text(String(inv[slot.key]), x + slotW - 18, FIELD.height - 22, 22, PALETTE.text, 'right');
      x += slotW;
    }
    x += 14;
    for (let i = 0; i < BUILD_ORDER.length; i += 1) {
      const kind = BUILD_ORDER[i];
      const b = BUILD[kind];
      const afford = inv.wood >= b.wood && inv.stone >= b.stone;
      const selected = state.selected === i;
      context.fillStyle = selected ? 'rgba(255,210,62,0.25)' : PALETTE.panel;
      context.fillRect(x, FIELD.height - 64, 140, 50);
      context.strokeStyle = selected ? '#ffd23e' : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 2;
      context.strokeRect(x, FIELD.height - 64, 140, 50);
      context.globalAlpha = afford ? 1 : 0.45;
      text(`[${b.key}] ${b.name}`, x + 10, FIELD.height - 44, 15, PALETTE.text, 'left');
      text(`${b.wood} wood · ${b.stone} stone`, x + 10, FIELD.height - 24, 13, PALETTE.muted, 'left');
      context.globalAlpha = 1;
      x += 148;
    }

    // Hints, just above the inventory bar so they never sit on it.
    let hint = 'Click / Space — chop & fight';
    const pyre = state.structures.find((s) => s.kind === KIND_PYRE && !s.lit);
    if (pyre && Math.hypot(p.x - pyre.x, p.y - pyre.y) < 78) hint = 'E — Light the signal pyre (3 wood)';
    else if (inv.berry > 0) hint = 'E — Eat a berry';
    text(hint, 16, FIELD.height - 76, 16, PALETTE.muted, 'left');
    text('B — build selected · P — pause · M — mute', FIELD.width - 16, FIELD.height - 76, 16, PALETTE.muted, 'right');

    // Toast, centre under the clock.
    if (state.toastT > 0) {
      context.globalAlpha = Math.min(1, state.toastT);
      text(state.toast, FIELD.width / 2, 92, 20, '#ffd23e', 'center');
      context.globalAlpha = 1;
    }

    // Build ghost: where the selected building would land.
    if (!state.over && !state.won) {
      const kind = BUILD_ORDER[state.selected];
      const b = BUILD[kind];
      const afford = inv.wood >= b.wood && inv.stone >= b.stone;
      const gx = p.x + Math.cos(p.facing) * 52;
      const gy = p.y + Math.sin(p.facing) * 52;
      context.globalAlpha = 0.55;
      context.strokeStyle = afford ? '#7ddc7d' : '#e86a5a';
      context.lineWidth = 2;
      context.setLineDash([6, 5]);
      context.beginPath();
      context.arc(gx, gy, 26, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      text(b.name, gx, gy - 34, 14, afford ? '#7ddc7d' : '#e86a5a', 'center');
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8, 12, 20, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, '#ffd23e', 'center');
  }

  function drawWorld(state) {
    if (ground === null || groundDecor !== state.decor.tufts) buildGround(state);
    context.drawImage(ground, 0, 0);
    drawPond(POND);
    const time = state.time;
    const all = [];
    for (const node of state.nodes) all.push({ y: node.y, draw: () => drawNode(node, time) });
    for (const s of state.structures) all.push({ y: s.y, draw: () => drawStructure(s, time) });
    for (const wolf of state.wolves) all.push({ y: wolf.y, draw: () => drawWolf(wolf, time, isNight(time)) });
    all.push({ y: state.player.y, draw: () => drawPlayer(state.player, time) });
    all.sort((a, b) => a.y - b.y);
    for (const item of all) item.draw();
    // Floating texts.
    for (const f of state.floats) {
      context.globalAlpha = Math.min(1, f.t);
      text(f.text, f.x, f.y, 18, f.color, 'center');
    }
    context.globalAlpha = 1;
    // Rain streaks.
    if (state.rain) {
      context.strokeStyle = 'rgba(180, 200, 230, 0.4)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 46; i += 1) {
        const rx = ((i * 173 + time * 340) % (FIELD.width + 40)) - 20;
        const ry = ((i * 97 + time * 620) % (FIELD.height + 40)) - 20;
        context.beginPath();
        context.moveTo(rx, ry);
        context.lineTo(rx - 6, ry + 16);
        context.stroke();
      }
    }
    // Fireflies at night.
    if (isNight(time)) {
      for (const f of state.decor.fireflies) {
        const a = 0.35 + 0.35 * Math.sin(time * f.speed + f.phase);
        context.globalAlpha = Math.max(0, a);
        circle(f.x + Math.sin(time * 0.3 + f.phase) * 14, f.y + Math.cos(time * 0.23 + f.phase) * 10, 2.2, '#d8f79a');
      }
      context.globalAlpha = 1;
    }
    // Night falls: darken, then warm light around the lantern, the fires and the pyre.
    const light = daylight(time) * (state.rain ? 0.85 : 1);
    if (light < 0.98) {
      context.fillStyle = `rgba(8, 14, 34, ${(1 - light) * 0.62})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalCompositeOperation = 'lighter';
      const glow = (x, y, r, color) => {
        const grad = context.createRadialGradient(x, y, 6, x, y, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        context.fillStyle = grad;
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.fill();
      };
      glow(state.player.x, state.player.y, 150, 'rgba(255, 190, 90, 0.34)');
      for (const s of state.structures) {
        if (s.kind === KIND_FIRE) glow(s.x, s.y, 190, 'rgba(255, 140, 50, 0.4)');
        if (s.kind === KIND_PYRE && s.lit) glow(s.x, s.y - 20, 280, 'rgba(255, 170, 60, 0.5)');
      }
      context.globalCompositeOperation = 'source-over';
    }
  }

  /** Paint one frame: the grove, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, info) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawWorld(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'You wake in a burnt-out grove with an axe, a lantern and an empty belly.',
        'Gather wood, stone and berries. Build a campfire, a shelter — and a signal pyre.',
        'Wolves hunt at night. Light the pyre and be rescued before the grove takes you.',
        '',
        'WASD / arrows — move      Click / Space — chop & fight      E — eat / light the pyre',
        '1 / 2 / 3 — choose what to build      B — build it      P — pause      M — mute',
      ];
      if (info.best > 0) lines.push(`Best run so far: ${info.best} day${info.best === 1 ? '' : 's'} survived.`);
      drawPanel('CINDERGROVE', lines, 'Press Space or click to begin');
      return;
    }
    drawHud(state, info.score);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The grove waits for you.'], 'Press P to carry on');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `You survived ${state.day} day${state.day === 1 ? '' : 's'} in the grove.`,
        `Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves driven off ${state.stats.wolvesDown}`,
        `Score ${info.score} · Best ${info.best} day${info.best === 1 ? '' : 's'}`,
      ];
      drawPanel('The grove takes you', lines, 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      const lines = [
        `A passing skiff sees your smoke on day ${state.day} and turns for shore.`,
        `Gathered ${state.stats.gathered} · built ${state.stats.built} · wolves driven off ${state.stats.wolvesDown}`,
        `Score ${info.score} · Best ${info.best} day${info.best === 1 ? '' : 's'}`,
      ];
      drawPanel('RESCUED!', lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
