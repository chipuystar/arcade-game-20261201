// NEON RUSH tuning: every number and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The HUD bar's height: play stays below it, so the runner is never hidden under the HUD. */
export const PLAY_TOP = 76;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  speed: 520,
  invulnerable: 1.5,
  startX: 640,
  startY: 560,
};

export const LIVES = 3;

/** Seconds of play per wave; speeds and spawn rates stop growing at MAX_WAVE. */
export const WAVE = { seconds: 15, max: 12 };

export const MINE = {
  minRadius: 16,
  maxRadius: 26,
  baseSpeed: 190,
  speedPerWave: 16,
  wobble: 60,
};

export const EMBER = {
  radius: 9,
  baseSpeed: 330,
  speedPerWave: 20,
  streamSize: 5,
};

export const WALL = {
  thickness: 26,
  gapHeight: 170,
  baseSpeed: 185,
  speedPerWave: 14,
};

export const ORB = {
  radius: 11,
  points: 10,
  baseSpeed: 150,
  trickle: 1.15,
};

export const SURGE_ORB = {
  radius: 14,
  points: 50,
  chance: 0.12,
};

/** A hazard counts as a near miss inside this extra ring around the player. */
export const NEAR_RING = 34;
/** Points per near miss, before the chain multiplier. */
export const NEAR_POINTS = 5;
/** Chain multiplier: 1 + chain * CHAIN_STEP, capped at CHAIN_MAX. */
export const CHAIN_STEP = 0.25;
export const CHAIN_MAX = 5;

export const PALETTE = {
  backdrop: '#07060f',
  backdrop2: '#0d0a24',
  grid: '#1a1440',
  star: '#8f86d8',
  player: '#22e6ff',
  playerCore: '#ffffff',
  mine: '#ff2d78',
  mineCore: '#ff7ab0',
  ember: '#ff7a1a',
  wall: '#b44dff',
  wallEdge: '#e0aaff',
  orb: '#ffd23f',
  surge: '#ff5ce1',
  panel: '#14102e',
  panelEdge: '#2e2560',
  text: '#f2f0ff',
  muted: '#9a92c8',
  danger: '#ff3b5c',
  good: '#37f2a5',
};

export const FONT_DISPLAY = "'Bungee', 'Arial Black', sans-serif";
export const FONT_HUD = "'Chakra Petch', 'Segoe UI', system-ui, sans-serif";

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-rush.best';
