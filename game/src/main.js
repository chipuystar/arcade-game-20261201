// NEON RUSH — entry point. This file wires the pieces together and owns
// the screen state machine (title, play, paused, over). It knows nothing
// about how the world moves or how a frame is painted; it asks the world
// to step, the input where the player wants to go, and the renderer to
// draw. Two ways to run it:
//   - plain: the loop below, driven by requestAnimationFrame;
//   - ?shot=start|play|danger|end&seed=N: one staged scene, painted twice,
//     then window.__shotReady is set so a screenshot can be taken.
import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilot, MOVES_9, stageShot } from './shots.js';

// How much lag one frame may replay, in seconds. A longer stall — a tab
// that was hidden, a slow frame — is skipped instead of fast-forwarded.
const LAG_CAP = 0.25;
// How far ahead the attract pilot looks while the title screen plays itself.
const ATTRACT_HORIZON = 0.55;

const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');

/** The seed from ?seed=N, or a fresh one when the page gives none. */
function seedFromQuery() {
  const raw = Number.parseInt(query.get('seed') ?? '', 10);
  return Number.isInteger(raw) ? raw : Math.floor(Math.random() * 4294967296);
}

/** The best score this browser remembers, or 0 when there is none. */
function recallBest() {
  try {
    const saved = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '', 10);
    return Number.isInteger(saved) && saved > 0 ? saved : 0;
  } catch {
    return 0;
  }
}

/** Remember a new best score; silently keep the visit-only value when storage is off. */
function recordBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private windows and blocked storage: the best score lasts this visit only.
  }
}

/**
 * One staged scene for a screenshot: stage it, paint it twice (fonts and
 * the first frame settle), then raise the flag the screenshot waits on.
 */
function presentShot(name, world, renderer) {
  const scene = stageShot(name, world);
  const job = { paintsLeft: 2 };
  const paintOnce = () => {
    renderer.draw(world.state, scene.screen, scene.best);
    job.paintsLeft -= 1;
    if (job.paintsLeft > 0) requestAnimationFrame(paintOnce);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paintOnce);
}

/**
 * A live game session: the screen it is on, the best score, the input,
 * and the lag the loop has banked. Every transition goes through a
 * method here, so the loop itself stays a thin driver.
 */
function createSession(canvas, status, world, renderer) {
  const input = createInput(canvas);
  const session = {
    screen: SCREEN_TITLE,
    best: recallBest(),
    lag: 0,
    previous: performance.now(),
  };

  // What screen readers (and anyone watching the page's text) hear.
  function say(message) {
    status.textContent = message;
  }

  function beginRun() {
    world.reset(false);
    session.lag = 0;
    session.screen = SCREEN_PLAY;
    say(`Playing. ${LIVES} lives. Steer, dodge the hazards, collect the orbs.`);
  }

  function finishRun() {
    session.screen = SCREEN_OVER;
    const points = world.state.score.points;
    if (points > session.best) {
      session.best = points;
      recordBest(points);
    }
    say(`Game over. Final score ${points}. Best ${session.best}. Taken out by ${world.state.lastDeath}.`);
  }

  function suspend() {
    if (session.screen !== SCREEN_PLAY) return;
    session.screen = SCREEN_PAUSED;
    say('Paused.');
  }

  function resume() {
    session.screen = SCREEN_PLAY;
    say('Playing.');
  }

  /** One-shot button presses: start, restart, pause, resume. */
  function pollButtons() {
    const pressed = input.takeActions();
    const confirm = (pressed & ACTION_CONFIRM) !== 0;
    const pause = (pressed & ACTION_PAUSE) !== 0;
    if (session.screen === SCREEN_TITLE || session.screen === SCREEN_OVER) {
      if (confirm) beginRun();
    } else if (session.screen === SCREEN_PLAY) {
      if (pause) suspend();
    } else if (pause || confirm) {
      resume();
    }
  }

  /** One fixed step of the world for the screen the game is on. */
  function advanceWorld() {
    if (session.screen === SCREEN_TITLE) {
      // The title screen plays itself: the pilot steers, orbs pay, nothing can kill.
      world.step(STEP, autopilot(world.state, ATTRACT_HORIZON, MOVES_9, true), null, true);
      return;
    }
    const events = world.step(STEP, input.keyVector(), input.mouseTarget(), false);
    if ((events & EVENT_OVER) !== 0) {
      finishRun();
      return;
    }
    if ((events & EVENT_HIT) !== 0) {
      const left = world.state.lives;
      say(left === 1
        ? `Hit by ${world.state.lastDeath}. One life left.`
        : `Hit by ${world.state.lastDeath}. ${left} lives left.`);
    }
  }

  /** One animation frame: bank the lag, drain whole steps, paint. */
  function tick(now) {
    requestAnimationFrame(tick);
    session.lag = Math.min(session.lag + (now - session.previous) / 1000, LAG_CAP);
    session.previous = now;
    pollButtons();
    if (session.screen === SCREEN_TITLE || session.screen === SCREEN_PLAY) {
      const steps = Math.floor(session.lag / STEP);
      for (let i = 0; i < steps; i += 1) {
        advanceWorld();
        session.lag -= STEP;
        if (session.screen !== SCREEN_TITLE && session.screen !== SCREEN_PLAY) break;
      }
    } else {
      session.lag = 0;
    }
    renderer.draw(world.state, session.screen, session.best);
  }

  // A hidden tab pauses a running game instead of letting hazards fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
  });

  say('NEON RUSH. Press Space or click to start.');
  requestAnimationFrame(tick);
  return session;
}

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seedFromQuery()));
const renderer = createRenderer(canvas);

if (shotName) presentShot(shotName, world, renderer);
else createSession(canvas, status, world, renderer);
