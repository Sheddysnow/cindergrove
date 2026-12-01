// Cindergrove — every tuning number and colour in one place.
// The world is a fixed 1280x720 clearing: the whole grove is on screen at once,
// so the danger is always visible and every screenshot reads at a glance.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one full day (dawn to dawn). */
export const DAY_SECONDS = 90;

export const PLAYER = {
  radius: 15,
  speed: 175,
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost per second while awake and moving about. */
  hungerDrain: 0.62,
  /** Health lost per second while starving (hunger at zero). */
  starveHurt: 2.2,
  /** Health regained per second while warm by a campfire. */
  firesideHeal: 2.4,
  /** Health regained per second while resting by the shelter. */
  shelterHeal: 1.1,
  swingCooldown: 0.38,
  swingRange: 78,
  swingArc: 1.9,
  swingDamage: 12,
  hurtCooldown: 0.9,
};

export const WOLF = {
  radius: 16,
  daySpeed: 72,
  nightSpeed: 118,
  maxHp: 36,
  biteDamage: 12,
  biteCooldown: 1.1,
  /** How close a wolf dares to come to a lit campfire. */
  fireKeepOut: 125,
  /** Wolves only hunt while the player is inside this range (or at night, anywhere). */
  huntRange: 430,
  daySpawnEvery: 26,
  nightSpawnEvery: 12,
  dayMax: 2,
  nightMax: 5,
};

export const NODE = {
  treeHits: 3,
  treeWood: 3,
  rockHits: 3,
  rockStone: 2,
  bushHits: 2,
  bushBerries: 2,
  /** Seconds before a stripped node grows back. */
  regrowSeconds: 55,
};

export const BUILD = {
  fire: { name: 'Campfire', wood: 5, stone: 2, key: '1', blurb: 'Warmth, light, keeps wolves back' },
  shelter: { name: 'Shelter', wood: 8, stone: 2, key: '2', blurb: 'Rest here: slow hunger, mend wounds' },
  pyre: { name: 'Signal Pyre', wood: 10, stone: 6, key: '3', blurb: 'Light it to be rescued — the way home' },
};
export const BUILD_ORDER = ['fire', 'shelter', 'pyre'];

/** Wood spent to light the signal pyre. */
export const PYRE_LIGHT_WOOD = 3;
/** Seconds of burning pyre before the rescue (win) screen. */
export const PYRE_WIN_SECONDS = 3;

export const EAT = { hunger: 18, health: 4 };

export const PALETTE = {
  backdrop: '#0d1420',
  grass: '#4a7a3d',
  grassDark: '#3d6834',
  grassLight: '#5b8f47',
  dirt: '#8a6b48',
  dirtDark: '#77592f',
  pond: '#3d7fa8',
  pondDeep: '#2c6390',
  pine: '#2c5e35',
  pineDark: '#22492a',
  oak: '#5d8a3c',
  oakDark: '#4a7031',
  trunk: '#6b4a2e',
  rock: '#8d9299',
  rockDark: '#6e737a',
  berry: '#c73e4e',
  bush: '#3f7a37',
  flower: '#e8d44d',
  playerCloak: '#c97e2e',
  playerCloakDark: '#a86520',
  playerSkin: '#e8b98a',
  playerHood: '#7a4a1e',
  wolf: '#5a5f6b',
  wolfDark: '#43474f',
  wolfEye: '#ffd23e',
  fireCore: '#ffb02e',
  fireOuter: '#e85d26',
  smoke: '#9aa0a8',
  panel: 'rgba(16, 22, 32, 0.88)',
  panelEdge: '#3a4a5e',
  text: '#f2ead8',
  muted: '#b8ab8d',
  hp: '#d84a3a',
  hunger: '#e8963c',
  night: '#0a1226',
  dusk: '#e8803c',
  dawn: '#f2b25c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'cindergrove.bestDays';
