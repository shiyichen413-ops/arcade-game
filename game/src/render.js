// Canvas rendering: the arena scales to the window with letterboxing, and
// every screen (title, play, paused, game over) is drawn from the same
// world state. Nothing here changes the simulation.

import { FIELD, PALETTE, FONT, FONT_MONO } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TWO_PI = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    return { scale, ox, oy, dpr };
  }

  /** Convert a canvas-pixel point to field coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const { scale, ox, oy } = fit();
    const px = (clientX - rect.left) * (canvas.width / rect.width);
    const py = (clientY - rect.top) * (canvas.height / rect.height);
    return { x: (px - ox) / scale, y: (py - oy) / scale };
  }

  function drawShip(x, y, angle, colour, core, invuln) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.shadowColor = colour;
    ctx.shadowBlur = 16;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 12);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(2, 0, 4.5, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.shadowColor = e.colour;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = e.colour;
    ctx.fillStyle = e.colour;
    ctx.lineWidth = 2.5;
    const r = e.radius;
    const pulse = 1 + Math.sin(e.age * 6 + e.phase) * 0.08;
    ctx.scale(pulse, pulse);
    if (e.kind === 'drifter') {
      // spiked disc
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TWO_PI;
        const rr = i % 2 === 0 ? r : r * 0.55;
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'weaver') {
      // diamond with inner eye
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b0d1a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, TWO_PI);
      ctx.fill();
    } else if (e.kind === 'splitter') {
      // hex shell
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TWO_PI + e.age * 0.8;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, TWO_PI);
      ctx.stroke();
    } else {
      // mini: small triangle
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.lineTo(-r, -r * 0.8); ctx.lineTo(-r, r * 0.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // hp pips for tough enemies
    if (e.hp > 1) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < e.hp; i += 1) {
        ctx.fillRect(e.x - 9 + i * 9, e.y - e.radius - 12, 6, 3);
      }
    }
  }

  function drawPowerup(u) {
    const colours = { shield: '#5aa9ff', rapid: '#ffe66d', spread: '#ff9e00', life: '#7dff9e' };
    const glyphs = { shield: 'S', rapid: 'R', spread: 'W', life: '+1' };
    const colour = colours[u.kind];
    ctx.save();
    ctx.translate(u.x, u.y);
    ctx.shadowColor = colour;
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(5, 6, 13, 0.85)';
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = colour;
    ctx.font = `bold ${u.kind === 'life' ? 12 : 14}px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyphs[u.kind], 0, 1);
    ctx.restore();
  }

  function drawHud(state, screen, best) {
    const p = state.player;
    ctx.save();
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, 52);
    ctx.fillStyle = PALETTE.border;
    ctx.fillRect(0, 52, FIELD.width, 2);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 26px ${FONT_MONO}`;
    ctx.fillText(String(state.score).padStart(7, '0'), 20, 27);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, 20, 44);

    // combo
    if (state.combo >= 2) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe66d';
      ctx.font = `bold 20px ${FONT_MONO}`;
      ctx.fillText(`COMBO x${Math.min(5, 1 + Math.floor(state.combo / 5))}  (${state.combo})`, FIELD.width / 2, 22);
      ctx.fillStyle = 'rgba(255, 230, 109, 0.35)';
      ctx.fillRect(FIELD.width / 2 - 60, 38, 120 * Math.max(0, state.comboTimer / 3), 4);
    }

    // wave
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT_MONO}`;
    ctx.fillText(`WAVE ${Math.max(1, state.wave)}`, FIELD.width - 20, 22);
    const left = state.enemies.filter((e) => e.active).length + state.spawnQueue;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT_MONO}`;
    ctx.fillText(state.waveState === 'intro' ? 'GET READY' : `${left} HOSTILE${left === 1 ? '' : 'S'}`, FIELD.width - 20, 44);

    // lives as small ships, tucked right of the score so they never
    // collide with the centred combo readout
    for (let i = 0; i < p.lives; i += 1) {
      const x = 168 + i * 26;
      ctx.save();
      ctx.translate(x, 26);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath();
      ctx.moveTo(10, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // active power-up timers
    let ty = 66;
    ctx.textAlign = 'left';
    ctx.font = `bold 13px ${FONT_MONO}`;
    if (p.shield) { ctx.fillStyle = '#5aa9ff'; ctx.fillText('SHIELD', 20, ty); ty += 18; }
    if (p.rapidTimer > 0) { ctx.fillStyle = '#ffe66d'; ctx.fillText(`RAPID ${p.rapidTimer.toFixed(0)}s`, 20, ty); ty += 18; }
    if (p.spreadTimer > 0) { ctx.fillStyle = '#ff9e00'; ctx.fillText(`SPREAD ${p.spreadTimer.toFixed(0)}s`, 20, ty); ty += 18; }
    if (p.dashCooldown > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('DASH …', 20, ty);
    }
    ctx.restore();
  }

  function banner(text, sub) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#4ef0e0';
    ctx.shadowBlur = 24;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText(text, FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(sub, FIELD.width / 2, FIELD.height / 2 + 12);
    ctx.restore();
  }

  function draw(state, screen, best) {
    const { scale, ox, oy } = fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);

    // screen shake
    if (state.shake > 0) {
      const s = state.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    // starfield
    for (const star of state.stars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.time * 2 + star.phase));
      ctx.globalAlpha = tw * star.depth;
      ctx.fillStyle = '#cdd8ff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;

    // neon grid
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); }
    for (let y = 80; y < FIELD.height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); }
    ctx.stroke();
    ctx.strokeStyle = PALETTE.border;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#2b3a6e';
    ctx.shadowBlur = 12;
    ctx.strokeRect(1.5, 1.5, FIELD.width - 3, FIELD.height - 3);
    ctx.shadowBlur = 0;

    // power-ups, enemies, bullets
    for (const u of state.powerups) if (u.active) drawPowerup(u);
    for (const e of state.enemies) if (e.active) drawEnemy(e);

    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      ctx.save();
      ctx.shadowColor = PALETTE.enemyBullet;
      ctx.shadowBlur = 10;
      ctx.fillStyle = PALETTE.enemyBullet;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    for (const b of state.bullets) {
      if (!b.active) continue;
      ctx.save();
      ctx.shadowColor = PALETTE.bullet;
      ctx.shadowBlur = 8;
      ctx.fillStyle = PALETTE.bullet;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // player
    const p = state.player;
    if (!state.over && p) {
      if (p.shield) {
        ctx.save();
        ctx.strokeStyle = 'rgba(90, 169, 255, 0.8)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#5aa9ff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 9, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      drawShip(p.x, p.y, p.angle, PALETTE.player, PALETTE.playerCore, p.invuln);
    }

    // particles
    for (const pt of state.particles) {
      if (!pt.active) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.colour;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // floating score popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pp of state.popups) {
      if (!pp.active) continue;
      ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
      ctx.fillStyle = pp.colour;
      ctx.font = `bold 16px ${FONT_MONO}`;
      ctx.fillText(pp.text, pp.x, pp.y);
    }
    ctx.globalAlpha = 1;

    // wave banners
    if (screen === SCREEN_PLAY) {
      if (state.waveState === 'intro' && !state.over) banner(`WAVE ${state.wave}`, 'hostiles incoming');
      else if (state.waveState === 'clear') banner('WAVE CLEAR', 'next wave incoming');
    }

    // HUD
    if (screen !== SCREEN_TITLE) drawHud(state, screen, best);

    // screens
    if (screen === SCREEN_TITLE) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 6, 13, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = '#4ef0e0';
      ctx.shadowBlur = 30;
      ctx.fillStyle = '#e8fffc';
      ctx.font = `bold 92px ${FONT}`;
      ctx.fillText('NEON VOID', FIELD.width / 2, FIELD.height / 2 - 110);
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `22px ${FONT}`;
      ctx.fillText('blast the swarm · chain combos · survive the waves', FIELD.width / 2, FIELD.height / 2 - 52);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('WASD / arrows — fly      mouse — aim      click / Space — fire      Shift — dash', FIELD.width / 2, FIELD.height / 2 + 30);
      ctx.fillText('grab S shield · R rapid · W spread · +1 life', FIELD.width / 2, FIELD.height / 2 + 62);
      ctx.fillStyle = '#ffe66d';
      ctx.font = `bold 24px ${FONT}`;
      ctx.fillText('press Space or click to launch', FIELD.width / 2, FIELD.height / 2 + 120);
      if (best > 0) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `18px ${FONT_MONO}`;
        ctx.fillText(`BEST ${best}`, FIELD.width / 2, FIELD.height / 2 + 158);
      }
      ctx.restore();
    } else if (screen === SCREEN_PAUSED) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 6, 13, 0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 48px ${FONT}`;
      ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `20px ${FONT}`;
      ctx.fillText('P / Esc to resume', FIELD.width / 2, FIELD.height / 2 + 30);
      ctx.restore();
    } else if (screen === SCREEN_OVER) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 6, 13, 0.62)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff4d6d';
      ctx.shadowColor = '#ff4d6d';
      ctx.shadowBlur = 24;
      ctx.font = `bold 64px ${FONT}`;
      ctx.fillText('GAME OVER', FIELD.width / 2, FIELD.height / 2 - 100);
      ctx.shadowBlur = 0;
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 34px ${FONT_MONO}`;
      ctx.fillText(`SCORE ${state.score}`, FIELD.width / 2, FIELD.height / 2 - 30);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `20px ${FONT_MONO}`;
      ctx.fillText(`WAVE ${state.wave}  ·  ${state.kills} KILLS  ·  BEST ${Math.max(best, state.score)}`, FIELD.width / 2, FIELD.height / 2 + 14);
      ctx.fillStyle = '#ffe66d';
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText('press R or click to fly again', FIELD.width / 2, FIELD.height / 2 + 66);
      ctx.restore();
    }
  }

  return { draw, toField };
}
