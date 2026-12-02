// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is the canvas's own size and CSS scales it to the
// window. Neon on near-black: one dominant cyan, one magenta accent, gold
// for what pays. Nothing here reads the clock or Math.random — every pulse
// and shake is a function of state.time, so a staged frame is identical
// every time it is painted.

import { FIELD, FONT_DISPLAY, FONT_HUD, LIVES, PALETTE } from './config.js';
import { KIND_EMBER, KIND_MINE, KIND_WALL } from './hazards.js';
import { multiplier } from './score.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD_H = 76;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  const bg = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  bg.addColorStop(0, PALETTE.backdrop2);
  bg.addColorStop(0.55, PALETTE.backdrop);
  bg.addColorStop(1, '#0a0618');

  // Fixed starfield: one seeded shuffle at boot, the same sky every run.
  const starRng = createRandom(1337);
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: starRng.range(0, FIELD.width),
      y: starRng.range(HUD_H, FIELD.height),
      r: starRng.range(0.8, 2.2),
      phase: starRng.range(0, Math.PI * 2),
    });
  }

  function text(value, x, y, font, color, align = 'left', baseline = 'alphabetic') {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(value, x, y);
  }

  function glowText(value, x, y, font, color, glow, align = 'center', baseline = 'alphabetic') {
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 22;
    text(value, x, y, font, color, align, baseline);
    ctx.restore();
  }

  function drawBackground(state) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) {
      ctx.moveTo(x, HUD_H);
      ctx.lineTo(x, FIELD.height);
    }
    for (let y = HUD_H + 80; y < FIELD.height; y += 80) {
      ctx.moveTo(0, y);
      ctx.lineTo(FIELD.width, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const star of stars) {
      ctx.globalAlpha = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(state.time * 1.6 + star.phase));
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawOrb(orb, time) {
    const pulse = 1 + 0.12 * Math.sin(time * 4 + orb.phase);
    const color = orb.kind === 'surge' ? PALETTE.surge : PALETTE.orb;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.radius * 0.38, 0, Math.PI * 2);
    ctx.fill();
    if (orb.kind === 'surge') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius + 7 + 2 * Math.sin(time * 5), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMine(hazard, time) {
    const pulse = 1 + 0.08 * Math.sin(time * 3 + hazard.phase);
    const r = hazard.radius * pulse;
    ctx.save();
    ctx.shadowColor = PALETTE.mine;
    ctx.shadowBlur = 18;
    // Spikes.
    ctx.fillStyle = PALETTE.mine;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + time * 0.6;
      ctx.beginPath();
      ctx.moveTo(hazard.x + Math.cos(a - 0.22) * r * 0.7, hazard.y + Math.sin(a - 0.22) * r * 0.7);
      ctx.lineTo(hazard.x + Math.cos(a) * r * 1.45, hazard.y + Math.sin(a) * r * 1.45);
      ctx.lineTo(hazard.x + Math.cos(a + 0.22) * r * 0.7, hazard.y + Math.sin(a + 0.22) * r * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.mineCore;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hazard.x - r * 0.25, hazard.y - r * 0.25, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEmber(hazard) {
    ctx.save();
    ctx.shadowColor = PALETTE.ember;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = PALETTE.ember;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hazard.x - hazard.vx * 0.06, hazard.y - hazard.vy * 0.06);
    ctx.lineTo(hazard.x, hazard.y);
    ctx.stroke();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath();
    ctx.arc(hazard.x, hazard.y, hazard.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWall(hazard, time) {
    const gapTop = hazard.gapY - hazard.gapHeight / 2;
    const gapBottom = hazard.gapY + hazard.gapHeight / 2;
    ctx.save();
    ctx.shadowColor = PALETTE.wall;
    ctx.shadowBlur = 16;
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(hazard.x, HUD_H, hazard.thickness, Math.max(0, gapTop - HUD_H));
    ctx.fillRect(hazard.x, gapBottom, hazard.thickness, FIELD.height - gapBottom);
    ctx.shadowBlur = 0;
    // Bright gap edges so the safe way through reads instantly.
    ctx.fillStyle = PALETTE.wallEdge;
    ctx.fillRect(hazard.x - 2, gapTop - 3, hazard.thickness + 4, 6);
    ctx.fillRect(hazard.x - 2, gapBottom - 3, hazard.thickness + 4, 6);
    const blink = 0.55 + 0.45 * Math.sin(time * 5);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(hazard.x + hazard.thickness / 2, gapTop + 16);
    ctx.lineTo(hazard.x + hazard.thickness / 2 - 9, gapTop + 2);
    ctx.lineTo(hazard.x + hazard.thickness / 2 + 9, gapTop + 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hazard.x + hazard.thickness / 2, gapBottom - 16);
    ctx.lineTo(hazard.x + hazard.thickness / 2 - 9, gapBottom - 2);
    ctx.lineTo(hazard.x + hazard.thickness / 2 + 9, gapBottom - 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawPlayer(state) {
    const player = state.player;
    const blink = player.invulnerable > 0 && Math.floor(state.time * 12) % 2 === 0;
    // Comet trail.
    for (let i = player.trail.length - 1; i >= 1; i -= 1) {
      const p = player.trail[i];
      const a = (1 - i / player.trail.length) * 0.5;
      ctx.globalAlpha = a;
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath();
      ctx.arc(p.x, p.y, player.radius * (1 - i / player.trail.length) * 0.8 + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Heading from the trail: the dart points where it is going.
    let angle = -Math.PI / 2;
    if (player.trail.length > 4) {
      const back = player.trail[4];
      angle = Math.atan2(player.y - back.y, player.x - back.x);
      if (Math.hypot(player.y - back.y, player.x - back.x) < 1) angle = -Math.PI / 2;
    }
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(angle);
    if (blink) ctx.globalAlpha = 0.35;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 20;
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(player.radius + 12, 0);
    ctx.lineTo(-player.radius * 0.8, -player.radius * 0.85);
    ctx.lineTo(-player.radius * 0.35, 0);
    ctx.lineTo(-player.radius * 0.8, player.radius * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath();
    ctx.arc(2, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best) {
    // Top bar.
    ctx.fillStyle = 'rgba(20, 16, 46, 0.92)';
    ctx.fillRect(0, 0, FIELD.width, HUD_H);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, HUD_H - 2, FIELD.width, 2);

    // Score, left — the biggest number in the HUD.
    text('SCORE', 24, 24, `700 15px ${FONT_HUD}`, PALETTE.muted);
    text(String(state.score.points), 24, 62, `34px ${FONT_DISPLAY}`, PALETTE.text);
    text(`BEST ${best}`, 24, 74, `600 13px ${FONT_HUD}`, PALETTE.muted);

    // Wave, centre, with progress to the next wave.
    const waveText = `WAVE ${state.waves.wave}`;
    text(waveText, FIELD.width / 2, 40, `28px ${FONT_DISPLAY}`, PALETTE.text, 'center');
    const progress = state.waves.timeInWave / 15;
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(FIELD.width / 2 - 110, 52, 220, 6);
    ctx.fillStyle = PALETTE.good;
    ctx.fillRect(FIELD.width / 2 - 110, 52, 220 * Math.min(1, progress), 6);

    // Lives, right, as runner darts.
    text('LIVES', FIELD.width - 24, 24, `700 15px ${FONT_HUD}`, PALETTE.muted, 'right');
    for (let i = 0; i < LIVES; i += 1) {
      const x = FIELD.width - 24 - i * 34 - 10;
      const y = 48;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = i < state.lives ? PALETTE.player : '#332c5e';
      ctx.shadowColor = PALETTE.player;
      ctx.shadowBlur = i < state.lives ? 10 : 0;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Chain badge under the lives.
    if (state.score.chain >= 2) {
      const mult = multiplier(state.score);
      text(`CHAIN x${mult.toFixed(2).replace(/0$/, '')}`, FIELD.width - 24, 74, `700 16px ${FONT_HUD}`, PALETTE.orb, 'right');
    }
    // One life left: say so, flashing.
    if (state.lives === 1 && !state.over) {
      const on = Math.sin(state.time * 6) > 0;
      if (on) text('LOW POWER — 1 LIFE LEFT', FIELD.width / 2, 72, `700 14px ${FONT_HUD}`, PALETTE.danger, 'center');
    }
  }

  function dim(alpha) {
    ctx.fillStyle = `rgba(7, 6, 15, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, best) {
    dim(0.45);
    glowText('NEON RUSH', FIELD.width / 2, 268, `92px ${FONT_DISPLAY}`, PALETTE.player, PALETTE.player, 'center');
    text('DODGE THE HAZARDS  ·  CHASE THE ORBS  ·  RIDE THE NEAR MISS', FIELD.width / 2, 312, `700 19px ${FONT_HUD}`, PALETTE.text, 'center');
    // Instruction panel.
    ctx.fillStyle = 'rgba(20, 16, 46, 0.9)';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    const pw = 640;
    const ph = 128;
    const px = (FIELD.width - pw) / 2;
    const py = 348;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 12);
    ctx.fill();
    ctx.stroke();
    text('ARROWS / WASD — STEER      MOUSE — FOLLOW THE POINTER', FIELD.width / 2, py + 34, `700 17px ${FONT_HUD}`, PALETTE.text, 'center');
    text('NEAR MISSES BUILD YOUR CHAIN — THREAD CLOSE TO WIN BIG', FIELD.width / 2, py + 64, `700 17px ${FONT_HUD}`, PALETTE.orb, 'center');
    text('3 LIVES  ·  WAVES GET FASTER  ·  SURGE ORBS ARE WORTH 50', FIELD.width / 2, py + 94, `600 15px ${FONT_HUD}`, PALETTE.muted, 'center');
    if (Math.sin(state.time * 4) > -0.2) {
      glowText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 540, `700 22px ${FONT_HUD}`, PALETTE.good, PALETTE.good, 'center');
    }
    if (best > 0) text(`BEST ${best}`, FIELD.width / 2, 584, `700 18px ${FONT_HUD}`, PALETTE.muted, 'center');
  }

  function drawPaused() {
    dim(0.6);
    glowText('PAUSED', FIELD.width / 2, 360, `64px ${FONT_DISPLAY}`, PALETTE.text, PALETTE.player, 'center');
    text('PRESS P TO RESUME', FIELD.width / 2, 412, `700 20px ${FONT_HUD}`, PALETTE.muted, 'center');
  }

  function drawOver(state, best) {
    dim(0.62);
    glowText('GAME OVER', FIELD.width / 2, 236, `72px ${FONT_DISPLAY}`, PALETTE.danger, PALETTE.mine, 'center');
    text('FINAL SCORE', FIELD.width / 2, 296, `700 17px ${FONT_HUD}`, PALETTE.muted, 'center');
    glowText(String(state.score.points), FIELD.width / 2, 368, `64px ${FONT_DISPLAY}`, PALETTE.orb, PALETTE.orb, 'center');
    text(`BEST WAVE ${state.bestWave}  ·  BEST CHAIN x${state.score.bestChain}  ·  BEST ${best}`, FIELD.width / 2, 412, `600 17px ${FONT_HUD}`, PALETTE.text, 'center');
    if (state.lastDeath !== '') {
      text(`TAKEN OUT BY ${state.lastDeath}`, FIELD.width / 2, 452, `700 20px ${FONT_HUD}`, PALETTE.danger, 'center');
    }
    if (Math.sin(state.time * 4) > -0.2) {
      text('PRESS SPACE TO RUN IT BACK', FIELD.width / 2, 516, `700 20px ${FONT_HUD}`, PALETTE.good, 'center');
    }
  }

  /** Paint one frame: the field, the HUD, then the panel for the screen the game is on. */
  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackground(state);
    // Screen shake: a deterministic wobble of the world, never of the HUD.
    ctx.save();
    if (state.shake > 0.2) {
      const sx = Math.sin(state.time * 91.7) * state.shake * 0.6;
      const sy = Math.cos(state.time * 113.3) * state.shake * 0.6;
      ctx.translate(sx, sy);
    }
    for (const orb of state.orbs) drawOrb(orb, state.time);
    for (const hazard of state.hazards) {
      if (hazard.kind === KIND_MINE) drawMine(hazard, state.time);
      else if (hazard.kind === KIND_EMBER) drawEmber(hazard);
      else if (hazard.kind === KIND_WALL) drawWall(hazard, state.time);
    }
    drawPlayer(state);
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    // Popups.
    for (const p of state.popups) {
      ctx.globalAlpha = Math.min(1, p.ttl / 0.4);
      text(p.text, p.x, p.y, `700 18px ${FONT_HUD}`, p.color, 'center');
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // One life left: a red vignette that never touches the HUD text.
    if (state.lives === 1 && !state.over && screen === SCREEN_PLAY) {
      const pulse = 0.10 + 0.06 * Math.sin(state.time * 5);
      const vg = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
      vg.addColorStop(0, 'rgba(255, 59, 92, 0)');
      vg.addColorStop(1, `rgba(255, 59, 92, ${pulse})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    drawHud(state, best);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw };
}
