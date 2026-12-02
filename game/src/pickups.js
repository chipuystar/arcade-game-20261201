// Pickups: gold orbs and the rare pink surge orb. Orbs drift down with a
// gentle sway and pay for risk — they spawn near hazards, never in empty
// space, so collecting means threading close to what can kill you.

import { FIELD, ORB, SURGE_ORB } from './config.js';

export const KIND_ORB = 'orb';
export const KIND_SURGE = 'surge';

export function spawnOrb(rng, x = null, y = null) {
  const surge = rng.chance(SURGE_ORB.chance);
  return {
    kind: surge ? KIND_SURGE : KIND_ORB,
    x: x ?? rng.range(50, FIELD.width - 50),
    y: y ?? -20,
    vy: rng.range(ORB.baseSpeed * 0.85, ORB.baseSpeed * 1.25),
    radius: surge ? SURGE_ORB.radius : ORB.radius,
    value: surge ? SURGE_ORB.points : ORB.points,
    phase: rng.range(0, Math.PI * 2),
    active: true,
  };
}

/** Advance one orb one step. Returns false when it has left the field. */
export function updateOrb(orb, dt, time) {
  orb.x += Math.sin(time * 1.8 + orb.phase) * 26 * dt;
  orb.y += orb.vy * dt;
  return orb.y < FIELD.height + 40;
}

/** True when the player circle collects the orb. */
export function collectsOrb(orb, px, py, pr) {
  const dx = orb.x - px;
  const dy = orb.y - py;
  const reach = orb.radius + pr + 4;
  return dx * dx + dy * dy < reach * reach;
}
