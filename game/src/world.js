// The game itself: the arena, the ship, the swarm, the waves, the score.
// Everything is plain data in pools allocated once at boot; step() advances
// one fixed tick and reports what happened as EVENT_* flags, so the loop
// and the screenshot staging share exactly the same rules.

import {
  COMBO_WINDOW, ENEMY, ENEMY_BULLET, FIELD, GRAZE_RADIUS, LIVES, MAX_LIVES,
  PLAYER, POOL, POWERUP_DROP, POWERUP_LIFE_SHARE, POWERUP_MAGNET, POWERUP_TTL,
  spawnInterval, waveSize,
} from './config.js';

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;
export const EVENT_POWERUP = 32;
export const EVENT_GRAZE = 64;

const TWO_PI = Math.PI * 2;

function pickKind(random, wave) {
  const roll = random();
  if (wave >= 3 && roll < 0.22) return 'splitter';
  if (wave >= 2 && roll < 0.55) return 'weaver';
  return 'drifter';
}

function edgePoint(random) {
  const side = Math.floor(random() * 4);
  const m = 36;
  if (side === 0) return { x: m + random() * (FIELD.width - 2 * m), y: m };
  if (side === 1) return { x: m + random() * (FIELD.width - 2 * m), y: FIELD.height - m };
  if (side === 2) return { x: m, y: m + random() * (FIELD.height - 2 * m) };
  return { x: FIELD.width - m, y: m + random() * (FIELD.height - 2 * m) };
}

export function createWorld(random) {
  const state = {
    time: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    wave: 0,
    waveState: 'intro',
    waveTimer: 2.0,
    spawnQueue: 0,
    spawnTimer: 0,
    over: false,
    shake: 0,
    kills: 0,
    player: null,
    enemies: [],
    bullets: [],
    enemyBullets: [],
    particles: [],
    popups: [],
    powerups: [],
    stars: [],
  };
  for (let i = 0; i < POOL.enemies; i += 1) state.enemies.push({ active: false });
  for (let i = 0; i < POOL.bullets; i += 1) state.bullets.push({ active: false });
  for (let i = 0; i < POOL.enemyBullets; i += 1) state.enemyBullets.push({ active: false });
  for (let i = 0; i < POOL.particles; i += 1) state.particles.push({ active: false });
  for (let i = 0; i < POOL.popups; i += 1) state.popups.push({ active: false });
  for (let i = 0; i < POOL.powerups; i += 1) state.powerups.push({ active: false });
  for (let i = 0; i < 90; i += 1) {
    state.stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      size: 0.6 + random() * 1.8,
      phase: random() * TWO_PI,
      depth: 0.3 + random() * 0.7,
    });
  }

  function spawnParticle(x, y, vx, vy, life, size, colour) {
    const p = state.particles.find((q) => !q.active);
    if (!p) return;
    p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life; p.size = size; p.colour = colour;
  }

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TWO_PI;
      const s = speed * (0.3 + random() * 0.7);
      spawnParticle(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.35 + random() * 0.45, 1.5 + random() * 2.5, colour);
    }
  }

  function popup(x, y, text, colour) {
    const p = state.popups.find((q) => !q.active);
    if (!p) return;
    p.active = true; p.x = x; p.y = y; p.text = text; p.colour = colour; p.life = 0.9; p.maxLife = 0.9;
  }

  function spawnEnemy(kind, x, y) {
    const e = state.enemies.find((q) => !q.active);
    if (!e) return;
    const def = ENEMY[kind];
    e.active = true; e.kind = kind; e.x = x; e.y = y;
    e.vx = 0; e.vy = 0; e.hp = def.hp; e.radius = def.radius;
    e.speed = def.speed * (1 + state.wave * 0.03);
    e.score = def.score; e.colour = def.colour;
    e.shootTimer = 1.2 + random() * 1.6;
    e.phase = random() * TWO_PI;
    e.age = 0;
  }

  function spawnBullet(x, y, angle, speed) {
    const b = state.bullets.find((q) => !q.active);
    if (!b) return;
    b.active = true; b.x = x; b.y = y;
    b.vx = Math.cos(angle) * speed; b.vy = Math.sin(angle) * speed;
    b.radius = PLAYER.bulletRadius;
  }

  function spawnEnemyBullet(x, y, angle) {
    const b = state.enemyBullets.find((q) => !q.active);
    if (!b) return;
    b.active = true; b.x = x; b.y = y;
    b.vx = Math.cos(angle) * ENEMY_BULLET.speed; b.vy = Math.sin(angle) * ENEMY_BULLET.speed;
    b.radius = ENEMY_BULLET.radius; b.grazed = false;
  }

  function dropPowerup(x, y) {
    if (random() > POWERUP_DROP) return;
    const p = state.powerups.find((q) => !q.active);
    if (!p) return;
    const roll = random();
    p.kind = roll < POWERUP_LIFE_SHARE ? 'life' : roll < 0.4 ? 'shield' : roll < 0.7 ? 'rapid' : 'spread';
    p.active = true; p.x = x; p.y = y;
    p.vx = (random() - 0.5) * 60; p.vy = (random() - 0.5) * 60;
    p.ttl = POWERUP_TTL;
  }

  function multiplier() {
    return Math.min(5, 1 + Math.floor(state.combo / 5));
  }

  function award(x, y, base) {
    const points = base * multiplier();
    state.score += points;
    popup(x, y, `+${points}`, '#ffe66d');
    return points;
  }

  function killEnemy(e, awardPoints) {
    e.active = false;
    state.kills += 1;
    burst(e.x, e.y, e.colour, e.kind === 'splitter' ? 26 : 14, 260);
    state.shake = Math.min(10, state.shake + (e.kind === 'splitter' ? 5 : 2));
    if (awardPoints) {
      state.combo += 1;
      state.comboTimer = COMBO_WINDOW;
      award(e.x, e.y, e.score);
    }
    if (e.kind === 'splitter') {
      spawnEnemy('mini', e.x - 18, e.y);
      spawnEnemy('mini', e.x + 18, e.y);
    }
    dropPowerup(e.x, e.y);
  }

  function hurtPlayer() {
    const p = state.player;
    if (p.invuln > 0 || state.over) return 0;
    if (p.shield) {
      p.shield = false;
      burst(p.x, p.y, '#5aa9ff', 18, 300);
      popup(p.x, p.y - 24, 'SHIELD DOWN', '#5aa9ff');
      p.invuln = 1.0;
      return EVENT_HIT;
    }
    p.lives -= 1;
    p.invuln = PLAYER.invulnerable;
    state.combo = 0;
    state.comboTimer = 0;
    state.shake = 14;
    burst(p.x, p.y, '#ff4d6d', 30, 340);
    for (const b of state.enemyBullets) {
      if (b.active) {
        const dx = b.x - p.x; const dy = b.y - p.y;
        if (dx * dx + dy * dy < 200 * 200) b.active = false;
      }
    }
    if (p.lives <= 0) {
      state.over = true;
      burst(p.x, p.y, '#4ef0e0', 60, 420);
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function startWave(n) {
    state.wave = n;
    state.waveState = 'intro';
    state.waveTimer = 2.0;
    state.spawnQueue = waveSize(n);
    state.spawnTimer = 0.5;
  }

  function reset() {
    for (const list of [state.enemies, state.bullets, state.enemyBullets, state.particles, state.popups, state.powerups]) {
      for (const item of list) item.active = false;
    }
    state.time = 0;
    state.score = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.kills = 0;
    state.over = false;
    state.shake = 0;
    state.player = {
      x: FIELD.width / 2, y: FIELD.height / 2 + 80,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      radius: PLAYER.radius, lives: LIVES,
      invuln: 0, fireTimer: 0, dashTimer: 0, dashCooldown: 0,
      shield: false, rapidTimer: 0, spreadTimer: 0,
    };
    startWave(1);
  }

  /** Advance one fixed tick. `input` is in field coordinates:
   * { mx, my, aimX, aimY, fire, dash }. `attract` runs the title-screen
   * drift: enemies wander, nothing shoots, the player never dies. */
  function step(dt, input, attract) {
    let events = 0;
    state.time += dt;
    const p = state.player;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

    // --- waves ---
    if (!attract && !state.over) {
      if (state.waveState === 'intro') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) state.waveState = 'fight';
      } else if (state.waveState === 'fight') {
        if (state.spawnQueue > 0) {
          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            state.spawnTimer = spawnInterval(state.wave);
            state.spawnQueue -= 1;
            const at = edgePoint(random);
            spawnEnemy(pickKind(random, state.wave), at.x, at.y);
          }
        } else if (!state.enemies.some((e) => e.active)) {
          state.waveState = 'clear';
          state.waveTimer = 2.5;
          const bonus = 100 * state.wave;
          state.score += bonus;
          popup(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${bonus}`, '#4ef0e0');
          events |= EVENT_WAVE;
        }
      } else if (state.waveState === 'clear') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) startWave(state.wave + 1);
      }
    }

    // --- player ---
    if (!state.over) {
      const len = Math.hypot(input.mx, input.my) || 1;
      const nx = input.mx / len; const ny = input.my / len;
      const moving = input.mx !== 0 || input.my !== 0;
      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
      } else {
        p.vx += nx * PLAYER.accel * dt * (moving ? 1 : 0);
        p.vy += ny * PLAYER.accel * dt * (moving ? 1 : 0);
        const drag = Math.max(0, 1 - PLAYER.drag * dt);
        p.vx *= drag; p.vy *= drag;
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > PLAYER.maxSpeed) {
          p.vx = (p.vx / speed) * PLAYER.maxSpeed;
          p.vy = (p.vy / speed) * PLAYER.maxSpeed;
        }
      }
      if (input.dash && p.dashCooldown <= 0 && moving) {
        p.dashTimer = PLAYER.dashTime;
        p.dashCooldown = PLAYER.dashCooldown;
        p.vx = nx * PLAYER.dashSpeed;
        p.vy = ny * PLAYER.dashSpeed;
        p.invuln = Math.max(p.invuln, PLAYER.dashInvulnerable);
        burst(p.x, p.y, '#4ef0e0', 8, 160);
      }
      if (p.dashCooldown > 0) p.dashCooldown -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = Math.min(FIELD.width - p.radius, Math.max(p.radius, p.x));
      p.y = Math.min(FIELD.height - p.radius, Math.max(p.radius, p.y));
      p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
      if (p.invuln > 0) p.invuln -= dt;
      if (p.rapidTimer > 0) p.rapidTimer -= dt;
      if (p.spreadTimer > 0) p.spreadTimer -= dt;

      // thrust trail
      if (moving && random() < 0.5) {
        spawnParticle(p.x - nx * 16, p.y - ny * 16, -nx * 60 + (random() - 0.5) * 40, -ny * 60 + (random() - 0.5) * 40, 0.3, 2, '#2b8a80');
      }

      // firing
      p.fireTimer -= dt;
      if (input.fire && p.fireTimer <= 0 && !attract) {
        p.fireTimer = p.rapidTimer > 0 ? 0.09 : PLAYER.fireInterval;
        const nose = p.radius + 8;
        const bx = p.x + Math.cos(p.angle) * nose;
        const by = p.y + Math.sin(p.angle) * nose;
        if (p.spreadTimer > 0) {
          spawnBullet(bx, by, p.angle - 0.14, PLAYER.bulletSpeed);
          spawnBullet(bx, by, p.angle, PLAYER.bulletSpeed);
          spawnBullet(bx, by, p.angle + 0.14, PLAYER.bulletSpeed);
        } else {
          spawnBullet(bx, by, p.angle, PLAYER.bulletSpeed);
        }
        spawnParticle(bx, by, Math.cos(p.angle) * 120, Math.sin(p.angle) * 120, 0.12, 3, '#ffe66d');
        events |= EVENT_SHOOT;
      }
    }

    // --- enemies ---
    for (const e of state.enemies) {
      if (!e.active) continue;
      e.age += dt;
      const dx = p.x - e.x; const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (e.kind === 'weaver') {
        const px = -dy / dist; const py = dx / dist;
        const sway = Math.sin(e.age * 3 + e.phase) * 90;
        e.vx = (dx / dist) * e.speed * 0.55 + px * sway;
        e.vy = (dy / dist) * e.speed * 0.55 + py * sway;
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && !attract && !state.over && dist < 560) {
          e.shootTimer = 2.0 + random() * 0.8;
          spawnEnemyBullet(e.x, e.y, Math.atan2(dy, dx));
        }
      } else {
        e.vx = (dx / dist) * e.speed;
        e.vy = (dy / dist) * e.speed;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = Math.min(FIELD.width - e.radius, Math.max(e.radius, e.x));
      e.y = Math.min(FIELD.height - e.radius, Math.max(e.radius, e.y));

      // ram the player
      if (!state.over && !attract && p.invuln <= 0) {
        const rr = e.radius + p.radius;
        if (dist < rr) {
          e.hp -= 1;
          if (e.hp <= 0) { killEnemy(e, true); events |= EVENT_KILL; }
          events |= hurtPlayer();
        }
      }
    }

    // --- player bullets ---
    for (const b of state.bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false; continue;
      }
      for (const e of state.enemies) {
        if (!e.active) continue;
        const dx = e.x - b.x; const dy = e.y - b.y;
        const rr = e.radius + b.radius;
        if (dx * dx + dy * dy < rr * rr) {
          b.active = false;
          e.hp -= 1;
          burst(b.x, b.y, '#ffe66d', 4, 140);
          if (e.hp <= 0) { killEnemy(e, true); events |= EVENT_KILL; }
          break;
        }
      }
    }

    // --- enemy bullets ---
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        b.active = false; continue;
      }
      if (state.over || attract) continue;
      const dx = p.x - b.x; const dy = p.y - b.y;
      const d2 = dx * dx + dy * dy;
      const rr = p.radius + b.radius;
      if (d2 < rr * rr) {
        b.active = false;
        events |= hurtPlayer();
      } else if (!b.grazed && d2 < GRAZE_RADIUS * GRAZE_RADIUS) {
        b.grazed = true;
        state.score += 10 * multiplier();
        events |= EVENT_GRAZE;
      }
    }

    // --- power-ups ---
    for (const u of state.powerups) {
      if (!u.active) continue;
      u.ttl -= dt;
      if (u.ttl <= 0) { u.active = false; continue; }
      const dx = p.x - u.x; const dy = p.y - u.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (!state.over && dist < POWERUP_MAGNET) {
        u.vx += (dx / dist) * 900 * dt;
        u.vy += (dy / dist) * 900 * dt;
      } else {
        u.vx *= Math.max(0, 1 - 2 * dt);
        u.vy *= Math.max(0, 1 - 2 * dt);
      }
      u.x += u.vx * dt;
      u.y += u.vy * dt;
      if (!state.over && dist < p.radius + 22) {
        u.active = false;
        if (u.kind === 'life') {
          p.lives = Math.min(MAX_LIVES, p.lives + 1);
          popup(p.x, p.y - 24, '+1 LIFE', '#7dff9e');
        } else if (u.kind === 'shield') {
          p.shield = true;
          popup(p.x, p.y - 24, 'SHIELD', '#5aa9ff');
        } else if (u.kind === 'rapid') {
          p.rapidTimer = 8;
          popup(p.x, p.y - 24, 'RAPID FIRE', '#ffe66d');
        } else {
          p.spreadTimer = 10;
          popup(p.x, p.y - 24, 'SPREAD SHOT', '#ff9e00');
        }
        events |= EVENT_POWERUP;
      }
    }

    // --- particles & popups ---
    for (const pt of state.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.active = false; continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.max(0, 1 - 2.5 * dt);
      pt.vy *= Math.max(0, 1 - 2.5 * dt);
    }
    for (const pp of state.popups) {
      if (!pp.active) continue;
      pp.life -= dt;
      if (pp.life <= 0) { pp.active = false; continue; }
      pp.y -= 34 * dt;
    }

    // --- attract mode: keep a few drifters wandering for the title screen ---
    if (attract) {
      const count = state.enemies.filter((e) => e.active).length;
      if (count < 5 && random() < 0.02) {
        const at = edgePoint(random);
        spawnEnemy('drifter', at.x, at.y);
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, startWave };
}
