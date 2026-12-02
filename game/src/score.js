// Score: points, the near-miss chain, and the multiplier it buys.
// Threading close to a hazard without touching it raises the chain; each
// orb and each near miss then pays its base value times the multiplier.
// One hit wipes the chain, so the big scores belong to the runs that stay
// clean. The wave bonus pays for surviving into a new wave.

import { CHAIN_MAX, CHAIN_STEP, NEAR_POINTS } from './config.js';

export function createScore() {
  return { points: 0, chain: 0, bestChain: 0 };
}

export function resetScore(score) {
  score.points = 0;
  score.chain = 0;
  score.bestChain = 0;
}

/** The current multiplier from the chain: 1x up to CHAIN_MAX. */
export function multiplier(score) {
  return Math.min(1 + score.chain * CHAIN_STEP, CHAIN_MAX);
}

/** Add an orb's value, multiplied. Returns the points actually banked. */
export function bankOrb(score, value) {
  const banked = Math.round(value * multiplier(score));
  score.points += banked;
  return banked;
}

/** A near miss: +1 chain, then its points at the new multiplier. */
export function bankNearMiss(score) {
  score.chain += 1;
  if (score.chain > score.bestChain) score.bestChain = score.chain;
  const banked = Math.round(NEAR_POINTS * multiplier(score));
  score.points += banked;
  return banked;
}

/** Surviving into a new wave pays 100 per wave number, unmultiplied. */
export function bankWaveBonus(score, wave) {
  const bonus = 100 * wave;
  score.points += bonus;
  return bonus;
}

/** A hit wipes the chain. */
export function breakChain(score) {
  score.chain = 0;
}
