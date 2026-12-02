// The screenshot scenes behind ?shot=start|play|danger|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame. The play pilot
// looks well ahead and chases orbs; the end pilot looks only a moment ahead
// and never chases, so it is caught out once the waves speed up, as a
// hurried player is.

import { FIELD, PLAY_TOP, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { KIND_LABEL, hitsPlayer } from './hazards.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const DANGER_SECONDS = 18;
const END_LIMIT_SECONDS = 600;

export const MOVES_9 = [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
  { x: 0.707, y: 0.707 }, { x: -0.707, y: 0.707 }, { x: 0.707, y: -0.707 }, { x: -0.707, y: -0.707 },
];
const MOVES_5 = [
  { x: 0, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

/** Where a hazard will be after `t` seconds, for the pilot's look-ahead. */
function predictedHazard(hazard, t) {
  if (hazard.kind === 'wall') return { ...hazard, x: hazard.x + hazard.vx * t };
  return {
    ...hazard,
    x: hazard.x + hazard.vx * t,
    y: hazard.y + hazard.vy * t,
  };
}

/** Whether an orb is bait: a hazard sits close enough that chasing it is a trap. */
function isGuarded(orb, hazards) {
  for (const hazard of hazards) {
    if (hazard.kind === 'wall') continue;
    if (Math.hypot(hazard.x - orb.x, hazard.y - orb.y) < 80) return true;
  }
  return false;
}

/**
 * Score one candidate move: stay alive first, chase the nearest safe orb
 * second. Danger is sampled halfway and at the end of the look-ahead, so a
 * hazard crossing the path mid-way is seen, not just one waiting at the
 * endpoint. The pilot prefers the lower two thirds of the field, where
 * falling hazards arrive last, and stays put when nothing threatens it.
 */
function scoreMove(state, move, horizon, chaseOrbs) {
  const player = state.player;
  let score = 0;
  if (move.x !== 0 || move.y !== 0) score -= 2;
  for (const t of [horizon * 0.5, horizon]) {
    const px = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + move.x * 520 * t));
    const py = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + move.y * 520 * t));
    // Keep off the edges.
    const edge = 70;
    if (px < edge) score -= (edge - px) * 0.4;
    if (px > FIELD.width - edge) score -= (px - (FIELD.width - edge)) * 0.4;
    if (py < PLAY_TOP + edge) score -= (PLAY_TOP + edge - py) * 0.4;
    if (py > FIELD.height - edge) score -= (py - (FIELD.height - edge)) * 0.4;
    // Prefer the lower field: falling hazards arrive there last.
    if (py < 400) score -= (400 - py) * 0.08;
    for (const hazard of state.hazards) {
      const future = predictedHazard(hazard, t);
      if (hitsPlayer(future, px, py, player.radius)) return -100000;
      // Too close is still bad: keep a wide margin.
      if (future.kind !== 'wall') {
        const dist = Math.hypot(future.x - px, future.y - py);
        const margin = future.radius + player.radius + 60;
        if (dist < margin) score -= (margin - dist) * 4;
      } else {
        const gapTop = future.gapY - future.gapHeight / 2;
        const gapBottom = future.gapY + future.gapHeight / 2;
        if (px + player.radius > future.x && px - player.radius < future.x + future.thickness) {
          if (py - player.radius < gapTop || py + player.radius > gapBottom) score -= 500;
        } else if (future.x - px < 220 && future.x > px) {
          // A wall is closing in: drift toward its gap before it arrives.
          const centre = (gapTop + gapBottom) / 2;
          score -= Math.abs(py - centre) * 0.1;
        }
      }
    }
  }
  if (chaseOrbs) {
    const px = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + move.x * 520 * horizon));
    const py = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + move.y * 520 * horizon));
    let nearestDist = Infinity;
    for (const orb of state.orbs) {
      if (isGuarded(orb, state.hazards)) continue;
      const d = Math.hypot(orb.x - px, orb.y - py);
      if (d < nearestDist) nearestDist = d;
    }
    if (nearestDist < 320) score -= nearestDist * 0.06;
  }
  return score;
}

/** The best of the candidate moves for this pilot. Also steers the live title screen. */
export function autopilot(state, horizon, moves, chaseOrbs) {
  let best = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const score = scoreMove(state, move, horizon, chaseOrbs);
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

function runFor(world, seconds, horizon, moves, chaseOrbs, attract) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world.state, horizon, moves, chaseOrbs), null, attract);
    if (events & EVENT_OVER) return false;
  }
  return true;
}

/**
 * Set `world` to the named scene (start, play, danger or end; any other
 * name is start) and return the screen to draw over it and the best score
 * to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'danger' && name !== 'end') {
    world.reset(true);
    runFor(world, START_SECONDS, 0.55, MOVES_9, true, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (const horizon of [0.55, 0.85, 1.1]) {
      world.reset(false);
      if (runFor(world, PLAY_SECONDS, horizon, MOVES_9, true, false)) {
        return { screen: SCREEN_PLAY, best: world.state.score.points };
      }
    }
    // Survival first, no orb chasing; then a shorter run if the long one will not hold.
    world.reset(false);
    if (runFor(world, PLAY_SECONDS, 1.4, MOVES_9, false, false)) {
      return { screen: SCREEN_PLAY, best: world.state.score.points };
    }
    world.reset(false);
    runFor(world, 14, 0.85, MOVES_9, true, false);
    return { screen: SCREEN_PLAY, best: world.state.score.points };
  }
  if (name === 'danger') {
    world.reset(false);
    if (!runFor(world, DANGER_SECONDS, 0.85, MOVES_9, true, false)) {
      world.reset(false);
      if (!runFor(world, DANGER_SECONDS, 1.1, MOVES_9, true, false)) {
        // Never stage danger on a dead run: a shorter build-up still holds.
        world.reset(false);
        runFor(world, 10, 1.1, MOVES_9, false, false);
      }
    }
    world.forceDanger();
    runFor(world, 0.5, 0.85, MOVES_9, true, false);
    return { screen: SCREEN_PLAY, best: world.state.score.points };
  }
  // end: the weak pilot, until the run ends — or the clock runs out.
  world.reset(false);
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilot(world.state, 0.15, MOVES_5, false), null, false);
    if (events & EVENT_OVER) break;
    if (i === END_LIMIT_SECONDS / STEP - 1) {
      const nearest = world.state.hazards[0];
      world.forceOver(nearest ? KIND_LABEL[nearest.kind] : 'EMBER STREAM');
    }
  }
  return { screen: SCREEN_OVER, best: world.state.score.points };
}
