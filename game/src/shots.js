// The screenshot scenes behind ?shot=start|play|wave|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (flee the nearest threat, aim at the nearest enemy,
// keep firing), so the frame is what a short game really looks like and the
// same seed always gives the same frame. The end scene's pilot stands still
// and never fires, so the swarm catches it, as a hurried player is.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const WAVE_SECONDS = 12;
const END_LIMIT_SECONDS = 600;

const ZERO = { mx: 0, my: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, fire: false, dash: false };

function nearestEnemy(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return { enemy: best, dist: bestD };
}

/** Flee the nearest enemy and the nearest enemy bullet; aim at the nearest enemy. */
function autopilot(state) {
  const p = state.player;
  let fx = 0;
  let fy = 0;
  const { enemy, dist } = nearestEnemy(state);
  if (enemy && dist < 260) {
    fx += (p.x - enemy.x) / dist;
    fy += (p.y - enemy.y) / dist;
  }
  let nearestBullet = null;
  let bulletD = Infinity;
  for (const b of state.enemyBullets) {
    if (!b.active) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bulletD) { bulletD = d; nearestBullet = b; }
  }
  if (nearestBullet && bulletD < 170) {
    fx += (p.x - nearestBullet.x) / bulletD;
    fy += (p.y - nearestBullet.y) / bulletD;
  }
  // drift back toward the middle so the ship never hugs a wall
  fx += (FIELD.width / 2 - p.x) / FIELD.width * 0.6;
  fy += (FIELD.height / 2 - p.y) / FIELD.height * 0.6;
  const len = Math.hypot(fx, fy) || 1;
  return {
    mx: fx / len,
    my: fy / len,
    aimX: enemy ? enemy.x : FIELD.width / 2,
    aimY: enemy ? enemy.y : FIELD.height / 2 - 100,
    fire: true,
    dash: false,
  };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, ZERO, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') world.startWave(5);
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'wave' ? WAVE_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const input = name === 'end' ? ZERO : autopilot(world.state);
    if (world.step(STEP, input, false) & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
