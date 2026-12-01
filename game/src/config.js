// Every tuning number and colour in one place. The arena is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 430,
  drag: 2.4,
  fireInterval: 0.16,
  bulletSpeed: 760,
  bulletRadius: 4,
  invulnerable: 2.0,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.3,
  dashInvulnerable: 0.3,
};

export const LIVES = 3;
export const MAX_LIVES = 5;

/** Enemy kinds: hp, speed, radius, score, colour. */
export const ENEMY = {
  drifter: { hp: 1, speed: 78, radius: 16, score: 50, colour: '#ff4d6d' },
  weaver: { hp: 2, speed: 105, radius: 15, score: 100, colour: '#c77dff' },
  splitter: { hp: 3, speed: 48, radius: 24, score: 150, colour: '#ff9e00' },
  mini: { hp: 1, speed: 150, radius: 10, score: 25, colour: '#ffb703' },
};

export const ENEMY_BULLET = { speed: 265, radius: 5 };

/** Wave n spawns this many enemies, spawned this far apart, at most. */
export function waveSize(n) {
  return 4 + 3 * n;
}
export function spawnInterval(n) {
  return Math.max(0.35, 1.05 - n * 0.07);
}

export const COMBO_WINDOW = 3.0;
export const GRAZE_RADIUS = 46;
export const POWERUP_DROP = 0.12;
export const POWERUP_LIFE_SHARE = 0.08;
export const POWERUP_MAGNET = 130;
export const POWERUP_TTL = 10;

export const POOL = {
  enemies: 96,
  bullets: 256,
  enemyBullets: 192,
  particles: 512,
  popups: 48,
  powerups: 24,
};

export const PALETTE = {
  backdrop: '#05060d',
  grid: '#131a33',
  border: '#2b3a6e',
  player: '#4ef0e0',
  playerCore: '#e8fffc',
  bullet: '#ffe66d',
  enemyBullet: '#ff5d8f',
  shield: '#5aa9ff',
  panel: 'rgba(10, 14, 30, 0.72)',
  text: '#eef1f5',
  muted: '#8b93a3',
  accent: '#ff4d6d',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_MONO = '"Cascadia Code", "SF Mono", Consolas, monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-void.best';
