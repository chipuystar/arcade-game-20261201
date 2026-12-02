// Waves: the escalation clock. Every WAVE.seconds the wave number rises
// and the game pays a wave bonus; between waves a scheduler deals out
// readable patterns — a mine rain, a laser wall with an orb line through
// its gap, an ember stream, a mine arc — on an interval that shrinks as
// the wave rises. Patterns cycle in a fixed order per wave so each wave
// reads differently instead of turning into noise.

import { EMBER, ORB, WAVE } from './config.js';
import { spawnEmber, spawnMine, spawnWall } from './hazards.js';
import { spawnOrb } from './pickups.js';

const PATTERNS = ['mines', 'wall', 'embers', 'arc'];

export function createWaves(rng) {
  return {
    rng,
    wave: 1,
    timeInWave: 0,
    spawnIn: 1.2,
    orbIn: 0.6,
    patternIndex: 0,
  };
}

export function resetWaves(waves) {
  waves.wave = 1;
  waves.timeInWave = 0;
  waves.spawnIn = 1.2;
  waves.orbIn = 0.6;
  waves.patternIndex = 0;
}

/**
 * Advance the clock one step, spawning patterns and orb trickles into
 * `field` ({ hazards, orbs }). Returns true when a new wave begins.
 */
export function stepWaves(waves, dt, field) {
  const { rng } = waves;
  waves.timeInWave += dt;
  let waveUp = false;
  if (waves.timeInWave >= WAVE.seconds) {
    waves.timeInWave -= WAVE.seconds;
    waves.wave = Math.min(waves.wave + 1, WAVE.max);
    waveUp = true;
  }
  const wave = waves.wave;

  waves.spawnIn -= dt;
  if (waves.spawnIn <= 0) {
    const pattern = PATTERNS[waves.patternIndex % PATTERNS.length];
    waves.patternIndex += 1;
    dealPattern(pattern, rng, wave, field);
    const base = Math.max(0.7, 1.7 - wave * 0.09);
    waves.spawnIn = base * rng.range(0.85, 1.2);
  }

  waves.orbIn -= dt;
  if (waves.orbIn <= 0) {
    field.orbs.push(spawnOrb(rng));
    if (rng.chance(0.4)) field.orbs.push(spawnOrb(rng));
    waves.orbIn = ORB.trickle * rng.range(0.8, 1.3);
  }
  return waveUp;
}

function dealPattern(pattern, rng, wave, field) {
  if (pattern === 'mines') {
    const count = Math.min(2 + wave, 6);
    for (let i = 0; i < count; i += 1) {
      field.hazards.push(spawnMine(rng, wave, null, -30 - i * 70));
    }
  } else if (pattern === 'wall') {
    const wall = spawnWall(rng, wave);
    field.hazards.push(wall);
    // An orb line through the gap: the reward sits inside the risk.
    for (let i = 0; i < 3; i += 1) {
      field.orbs.push(spawnOrb(rng, wall.x - 90 - i * 46, wall.gapY + (i - 1) * 34));
    }
  } else if (pattern === 'embers') {
    const startX = rng.range(700, 1180);
    for (let i = 0; i < EMBER.streamSize; i += 1) {
      field.hazards.push(spawnEmber(rng, wave, startX + i * 44, -20 - i * 52));
    }
  } else {
    // Mine arc: a curved row sweeping down together.
    const centre = rng.range(320, 960);
    const count = Math.min(4 + wave, 8);
    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      field.hazards.push(spawnMine(rng, wave, centre + t * 560, -30 - Math.abs(t) * 130));
    }
  }
}
