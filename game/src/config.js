// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The turkey runs left-to-right through a farm at sunset, escaping to the forest 1000 m away.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Metres of run: the escape line. One metre is this many pixels of world scrolled. */
export const PX_PER_METRE = 20;
export const ESCAPE_METRES = 1000;

export const TURKEY = {
  /** Fixed screen x of the turkey: the world scrolls past it. */
  x: 300,
  width: 64,
  height: 64,
  slideHeight: 34,
  /** Jump physics: -1000 px/s up, 2400 px/s^2 down: ~0.83 s in the air, ~208 px high. */
  jumpVelocity: -1000,
  gravity: 2400,
  invulnerable: 1.5,
  /** How long a slide lasts, and how long a stumble (after a hit) slows the turkey. */
  slideTime: 0.7,
  stumbleTime: 0.8,
  /** Speed multiplier while stumbling, and while bursting away from the farmer. */
  stumbleSpeed: 0.45,
  burstSpeed: 1.45,
  burstTime: 1.0,
};

export const LIVES = 3;

/** Base scroll speed (px/s) at 0 m, and how much faster it gets by 1000 m. */
export const SPEED = { base: 260, gain: 240, max: 500 };
/** Left slows the turkey, Right speeds it up: multipliers on the base speed. */
export const NUDGE = { slow: 0.82, fast: 1.18 };

export const FARMER = {
  /** Gap (px) between the turkey and the farmer at the start, and its ceiling. */
  gapStart: 150,
  gapMax: 240,
  /** The gap reset after the farmer catches the turkey (plus a speed burst away). */
  gapAfterCatch: 160,
  /** The farmer runs at this fraction of the turkey's base speed: he gains whenever the
   * turkey stumbles (x0.45) or dawdles (Left), and loses ground when it bursts or hurries. */
  speedFactor: 0.9,
};

export const HAZARD = {
  /** Seconds between hazard spawns at 0 m and at 1000 m (linear in distance). */
  intervalStart: 1.7,
  intervalEnd: 1.0,
  /** Distance gates (m): fences first, then ovens, then knives, then hay bales. */
  ovenAt: 80,
  knifeAt: 150,
  hayAt: 200,
  oven: { width: 80, height: 74 },
  fence: { width: 34, height: 48 },
  hay: { width: 100, height: 64 },
  /** The blade hangs at head height (top y at bob 0) and bobs ±20 px: standing, it is
   * dangerous while the bob is high; sliding, the turkey's head stays below it always. */
  knife: { width: 30, height: 56, hangTop: 545, bob: 20, dangerBob: 3 },
};

export const CORN = {
  size: 22,
  points: 10,
  goldenPoints: 50,
  /** Chance a corn spawn is one golden cob instead of a kernel arc. */
  goldenChance: 0.12,
  interval: 1.15,
  intervalJitter: 0.7,
  /** Kernels in one arc, and how high the arc rises above the ground. */
  arcCount: 5,
  arcHeight: 130,
};

/** How many hazards / pickups / particles / popups can exist at once; pools are allocated once. */
export const POOL_SIZE = 64;

export const PALETTE = {
  backdrop: '#1b0f2e',
  skyTop: '#2b1055',
  skyMid: '#c94b7c',
  skyLow: '#ff9a5c',
  sun: '#ffd76a',
  sunGlow: 'rgba(255, 190, 90, 0.35)',
  cloud: 'rgba(255, 214, 180, 0.55)',
  far: '#4a235a',
  farBarn: '#3a1c46',
  ground: '#6b4423',
  groundTop: '#8a5a2e',
  grass: '#7da23f',
  turkeyBody: '#8a5230',
  turkeyDark: '#6e3f22',
  tail: ['#a0522d', '#d2691e', '#e8a33c', '#c94b2d'],
  head: '#e8d9c0',
  beak: '#e8a33c',
  wattle: '#e5534b',
  farmerShirt: '#c0392b',
  farmerPants: '#2e5fa3',
  farmerSkin: '#e8b98a',
  farmerHat: '#d9b64a',
  ovenBody: '#23232b',
  ovenDoor: '#ff7a2a',
  flame: ['#ffd23e', '#ff8a2a', '#e5534b'],
  knifeBlade: '#d7dce4',
  knifeHandle: '#7a4a26',
  fence: '#7a5230',
  hay: '#e8c95a',
  hayDark: '#c9a83c',
  corn: '#f2c94c',
  golden: '#ffd700',
  panel: 'rgba(24, 16, 40, 0.92)',
  panelEdge: '#e8a33c',
  text: '#fdf6e3',
  muted: '#d9c7a7',
  heart: '#e5534b',
  heartEmpty: '#5a4350',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
