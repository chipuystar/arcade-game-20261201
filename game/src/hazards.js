// Hazards: the three things that can end a run, each with its own shape and
// motion so the eye can read the threat at a glance.
//   mine  — a spiked circle drifting down with a sine wobble (magenta).
//   ember — a small fast circle in diagonal streams (orange).
//   wall  — a vertical laser bar sweeping in from the right with one gap (violet).
// A hazard is one plain object; every function here is pure over that object
// plus the wave number, so the world can step a whole field of them.

import { EMBER, FIELD, MINE, WALL } from './config.js';

export const KIND_MINE = 'mine';
export const KIND_EMBER = 'ember';
export const KIND_WALL = 'wall';

/** Human-readable name shown when a hazard ends a run. */
export const KIND_LABEL = {
  [KIND_MINE]: 'SPIKE MINE',
  [KIND_EMBER]: 'EMBER STREAM',
  [KIND_WALL]: 'LASER WALL',
};

export function spawnMine(rng, wave, x = null, y = null) {
  const speed = MINE.baseSpeed + MINE.speedPerWave * (wave - 1);
  return {
    kind: KIND_MINE,
    x: x ?? rng.range(40, FIELD.width - 40),
    y: y ?? -30,
    vx: rng.range(-40, 40),
    vy: rng.range(speed * 0.85, speed * 1.15),
    radius: rng.range(MINE.minRadius, MINE.maxRadius),
    phase: rng.range(0, Math.PI * 2),
    active: true,
    counted: false,
  };
}

export function spawnEmber(rng, wave, x = null, y = null) {
  const speed = EMBER.baseSpeed + EMBER.speedPerWave * (wave - 1);
  return {
    kind: KIND_EMBER,
    x: x ?? rng.range(60, FIELD.width - 60),
    y: y ?? -20,
    vx: rng.range(-speed * 0.45, -speed * 0.15),
    vy: rng.range(speed * 0.7, speed),
    radius: EMBER.radius,
    phase: rng.range(0, Math.PI * 2),
    active: true,
    counted: false,
  };
}

/** A wall spans the full height with one gap; `gapY` is the gap centre. */
export function spawnWall(rng, wave) {
  const speed = WALL.baseSpeed + WALL.speedPerWave * (wave - 1);
  return {
    kind: KIND_WALL,
    x: FIELD.width + 40,
    gapY: rng.range(140, FIELD.height - 140),
    gapHeight: WALL.gapHeight,
    thickness: WALL.thickness,
    vx: -speed,
    vy: 0,
    radius: 0,
    phase: 0,
    active: true,
    counted: false,
  };
}

/** Advance one hazard one step. Returns false when it has left the field. */
export function updateHazard(hazard, dt, time) {
  if (hazard.kind === KIND_MINE) {
    hazard.x += (hazard.vx + Math.sin(time * 2.2 + hazard.phase) * MINE.wobble) * dt;
    hazard.y += hazard.vy * dt;
    return hazard.y < FIELD.height + 60 && hazard.x > -60 && hazard.x < FIELD.width + 60;
  }
  if (hazard.kind === KIND_EMBER) {
    hazard.x += hazard.vx * dt;
    hazard.y += hazard.vy * dt;
    return hazard.y < FIELD.height + 40 && hazard.x > -40;
  }
  hazard.x += hazard.vx * dt;
  return hazard.x + hazard.thickness > -40;
}

/** True when the hazard's shape touches the player circle. */
export function hitsPlayer(hazard, px, py, pr) {
  if (hazard.kind === KIND_WALL) {
    const inX = px + pr > hazard.x && px - pr < hazard.x + hazard.thickness;
    if (!inX) return false;
    const gapTop = hazard.gapY - hazard.gapHeight / 2;
    const gapBottom = hazard.gapY + hazard.gapHeight / 2;
    return py - pr < gapTop || py + pr > gapBottom;
  }
  const dx = hazard.x - px;
  const dy = hazard.y - py;
  const reach = hazard.radius + pr;
  return dx * dx + dy * dy < reach * reach;
}

/**
 * True when the hazard is close enough to count as a near miss: inside the
 * near ring, but not touching. Walls count once they have passed the player
 * while the player threaded the gap.
 */
export function isNearMiss(hazard, px, py, pr, nearRing) {
  if (hazard.counted) return false;
  if (hazard.kind === KIND_WALL) {
    if (hazard.x + hazard.thickness < px - pr) {
      const gapTop = hazard.gapY - hazard.gapHeight / 2;
      const gapBottom = hazard.gapY + hazard.gapHeight / 2;
      return py - pr > gapTop && py + pr < gapBottom;
    }
    return false;
  }
  const dx = hazard.x - px;
  const dy = hazard.y - py;
  const dist = Math.hypot(dx, dy);
  const reach = hazard.radius + pr;
  return dist < reach + nearRing && dist >= reach;
}
