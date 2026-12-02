// The world: one state object and the fixed-step advance that moves it.
// The world owns the player, the hazards, the orbs, the wave clock, the
// score, the particles and the floating popups. It never reads the clock,
// the network or Math.random — every spawn flows from the seeded random it
// was created with, so the same seed always plays the same game.

import { FIELD, NEAR_RING, PLAY_TOP, PLAYER } from './config.js';
import { createPlayer, resetPlayer, updatePlayer } from './player.js';
import { KIND_LABEL, hitsPlayer, isNearMiss, updateHazard } from './hazards.js';
import { collectsOrb, updateOrb } from './pickups.js';
import { createWaves, resetWaves, stepWaves } from './waves.js';
import { bankNearMiss, bankOrb, bankWaveBonus, breakChain, createScore, resetScore } from './score.js';

export const EVENT_ORB = 1;
export const EVENT_NEAR = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;

const MAX_PARTICLES = 240;

export function createWorld(random) {
  const state = {
    random,
    time: 0,
    player: createPlayer(),
    hazards: [],
    orbs: [],
    particles: [],
    popups: [],
    score: createScore(),
    lives: 3,
    waves: createWaves(random),
    over: false,
    lastDeath: '',
    shake: 0,
    bestWave: 1,
    attract: false,
  };
  return {
    state,
    reset,
    step,
    forceDanger,
    forceOver,
  };

  function reset(attract = false) {
    state.time = 0;
    state.attract = attract;
    state.hazards.length = 0;
    state.orbs.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    state.lives = 3;
    state.over = false;
    state.lastDeath = '';
    state.shake = 0;
    state.bestWave = 1;
    resetPlayer(state.player);
    resetScore(state.score);
    resetWaves(state.waves);
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= MAX_PARTICLES) return;
      const angle = state.random.range(0, Math.PI * 2);
      const v = state.random.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: state.random.range(0.35, 0.8),
        maxLife: 0.8,
        color,
        size: state.random.range(2, 5),
      });
    }
  }

  function popup(x, y, text, color) {
    // Stack a popup above any live one it would print over, and keep it
    // inside the field so its text is never cut off at an edge.
    let stacked = 0;
    for (const p of state.popups) {
      if (Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 26) stacked += 1;
    }
    const clampedX = Math.min(FIELD.width - 100, Math.max(100, x));
    // Popups rise ~32px over their life: spawn low enough that they never
    // rise under the HUD bar.
    const clampedY = Math.max(PLAY_TOP + 56, y - stacked * 22);
    state.popups.push({ x: clampedX, y: clampedY, text, color, ttl: 0.95 });
    if (state.popups.length > 12) state.popups.shift();
  }

  /**
   * Advance the world one fixed step. `vector` is the steering vector (or
   * null), `target` the mouse position (or null), `attract` true on the
   * title screen, where hazards cannot kill. Returns EVENT_* flags.
   */
  function step(dt, vector, target, attract) {
    let events = 0;
    state.time += dt;
    const player = state.player;

    updatePlayer(player, dt, vector, target);

    const waveUp = stepWaves(state.waves, dt, state);
    if (waveUp) {
      if (state.waves.wave > state.bestWave) state.bestWave = state.waves.wave;
      const bonus = attract ? 0 : bankWaveBonus(state.score, state.waves.wave);
      popup(player.x, player.y - 44, bonus > 0 ? `WAVE ${state.waves.wave}  +${bonus}` : `WAVE ${state.waves.wave}`, '#37f2a5');
      events |= EVENT_WAVE;
    }

    // Hazards move; the dead ones leave.
    for (let i = state.hazards.length - 1; i >= 0; i -= 1) {
      if (!updateHazard(state.hazards[i], dt, state.time)) state.hazards.splice(i, 1);
    }
    for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
      if (!updateOrb(state.orbs[i], dt, state.time)) state.orbs.splice(i, 1);
    }

    // Near misses pay for risk: close, but not touching.
    for (const hazard of state.hazards) {
      if (isNearMiss(hazard, player.x, player.y, player.radius, NEAR_RING)) {
        hazard.counted = true;
        const banked = bankNearMiss(state.score);
        popup(player.x, player.y - 30, `NEAR MISS +${banked}`, '#22e6ff');
        burst(player.x, player.y, '#22e6ff', 6, 160);
        events |= EVENT_NEAR;
      }
    }

    // Orbs pay, multiplied by the chain.
    for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
      const orb = state.orbs[i];
      if (collectsOrb(orb, player.x, player.y, player.radius)) {
        const banked = bankOrb(state.score, orb.value);
        popup(orb.x, orb.y - 18, orb.kind === 'surge' ? `SURGE +${banked}` : `+${banked}`, orb.kind === 'surge' ? '#ff5ce1' : '#ffd23f');
        burst(orb.x, orb.y, orb.kind === 'surge' ? '#ff5ce1' : '#ffd23f', orb.kind === 'surge' ? 14 : 8, 220);
        state.orbs.splice(i, 1);
        events |= EVENT_ORB;
      }
    }

    // Hits: one life, the chain wiped, a reason recorded. Attract mode never dies.
    if (!attract && !state.over && player.invulnerable <= 0) {
      for (let i = 0; i < state.hazards.length; i += 1) {
        const hazard = state.hazards[i];
        if (hitsPlayer(hazard, player.x, player.y, player.radius)) {
          state.hazards.splice(i, 1);
          state.lives -= 1;
          state.lastDeath = KIND_LABEL[hazard.kind];
          breakChain(state.score);
          player.invulnerable = PLAYER.invulnerable;
          state.shake = 14;
          burst(player.x, player.y, '#ff2d78', 26, 320);
          popup(player.x, player.y - 34, `HIT — ${state.lastDeath}`, '#ff3b5c');
          events |= EVENT_HIT;
          if (state.lives <= 0) {
            state.over = true;
            events |= EVENT_OVER;
          }
          break;
        }
      }
    }

    // Particles and popups age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const p = state.popups[i];
      p.y -= 34 * dt;
      p.ttl -= dt;
      if (p.ttl <= 0) state.popups.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 30 * dt);
    return events;
  }

  /**
   * Stage the danger shot: one life left, a hot chain, and a wall plus a
   * mine cluster closing in, with brief protection so the frame holds.
   */
  function forceDanger() {
    const player = state.player;
    const rng = state.random;
    state.lives = 1;
    state.score.chain = 6;
    if (state.score.chain > state.score.bestChain) state.score.bestChain = 6;
    player.invulnerable = 2;
    state.hazards.push({
      kind: 'wall', x: FIELD.width - 260, gapY: player.y + 40, gapHeight: 170,
      thickness: 26, vx: -260, vy: 0, radius: 0, phase: 0, active: true, counted: false,
    });
    for (let i = 0; i < 3; i += 1) {
      state.hazards.push({
        kind: 'mine',
        x: player.x - 190 + i * 190 + rng.range(-24, 24),
        y: player.y - 190 + rng.range(-20, 20),
        vx: rng.range(-30, 30), vy: 150, radius: 22,
        phase: rng.range(0, Math.PI * 2), active: true, counted: false,
      });
    }
    for (let i = 0; i < 2; i += 1) {
      state.orbs.push({
        kind: 'orb', x: player.x - 60 + i * 120, y: player.y - 110,
        vy: 150, radius: 11, value: 10, phase: i, active: true,
      });
    }
    popup(player.x, player.y - 52, 'CHAIN x2.5', '#ffd23f');
  }

  /** End a run on purpose (the end shot, when the pilot survives too long). */
  function forceOver(label) {
    if (state.over) return;
    state.lives = 0;
    state.over = true;
    state.lastDeath = label || 'EMBER STREAM';
    state.shake = 18;
    burst(state.player.x, state.player.y, '#ff2d78', 30, 340);
  }
}
