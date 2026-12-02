// The runner: a neon dart that steers freely in two dimensions. Movement
// answers in the same frame the input arrives — velocity is set directly
// from the steering vector, never eased toward it — and the dart leaves a
// short trail the renderer draws as a fading comet tail.

import { FIELD, PLAY_TOP, PLAYER } from './config.js';

export function createPlayer() {
  return {
    x: PLAYER.startX,
    y: PLAYER.startY,
    radius: PLAYER.radius,
    /** Seconds of post-hit protection left. */
    invulnerable: 0,
    /** Recent positions, newest first, for the trail. */
    trail: [],
  };
}

export function resetPlayer(player) {
  player.x = PLAYER.startX;
  player.y = PLAYER.startY;
  player.invulnerable = 0;
  player.trail.length = 0;
}

/**
 * Steer the runner for one step. `vector` is a normalised steering vector
 * (or null); `target` is a mouse position in field coordinates (or null).
 * Keys win over the mouse; the mouse steers toward the pointer and stops
 * on arrival, so a click never drags the runner past the pointer.
 */
export function updatePlayer(player, dt, vector, target) {
  let vx = 0;
  let vy = 0;
  if (vector !== null) {
    vx = vector.x * PLAYER.speed;
    vy = vector.y * PLAYER.speed;
  } else if (target !== null) {
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const speed = Math.min(PLAYER.speed, dist * 8);
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    }
  }
  // The dart's nose sticks out past its radius: keep the whole sprite on screen.
  const margin = player.radius + 12;
  player.x = Math.min(FIELD.width - margin, Math.max(margin, player.x + vx * dt));
  player.y = Math.min(FIELD.height - margin, Math.max(PLAY_TOP + margin, player.y + vy * dt));
  if (player.invulnerable > 0) player.invulnerable -= dt;
  player.trail.unshift({ x: player.x, y: player.y });
  if (player.trail.length > 14) player.trail.pop();
}
