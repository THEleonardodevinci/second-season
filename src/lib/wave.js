import { WAVE_DURATION_MS } from "./constants.js";

// THE SCORE WAVE
// Instead of final scores appearing instantly, each player's points arrive as
// random "bursts" spread across 1 hour, so it feels like games are happening live.
//
// Design: when an admin starts the wave, we precompute (seeded) a burst plan
// per player and store it once. Every client can then deterministically render
// "points so far" from (plan, now) with zero extra writes. At T+60min the
// visible total for every player exactly equals the true final score.

// Mulberry32 — tiny seeded PRNG so all clients agree on the same randomness
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Build a burst plan: 4–9 bursts at random times, sizes sum to finalScore.
export function buildBurstPlan(playerId, finalScore, waveSeed) {
  const rng = mulberry32(hashStr(playerId + ":" + waveSeed));
  const nBursts = 4 + Math.floor(rng() * 6);
  // random positive weights -> normalized to finalScore (handles negatives too)
  const weights = Array.from({ length: nBursts }, () => 0.2 + rng());
  const wSum = weights.reduce((a, b) => a + b, 0);
  const times = Array.from({ length: nBursts }, () => rng() * 0.95 * WAVE_DURATION_MS)
    .sort((a, b) => a - b);
  let allocated = 0;
  const bursts = times.map((t, i) => {
    const raw = (weights[i] / wSum) * finalScore;
    const amt = i === nBursts - 1
      ? Math.round((finalScore - allocated) * 100) / 100   // last burst trues-up rounding
      : Math.round(raw * 10) / 10;
    allocated = Math.round((allocated + amt) * 100) / 100;
    return { atMs: Math.round(t), amount: amt };
  });
  return bursts;
}

// Points visible for a player at time `now`, given wave start + plan
export function pointsAt(now, waveStartMs, bursts, finalScore) {
  const elapsed = now - waveStartMs;
  if (elapsed >= WAVE_DURATION_MS) return finalScore;   // wave over: truth
  if (elapsed < 0) return 0;
  let pts = 0;
  for (const b of bursts) if (b.atMs <= elapsed) pts += b.amount;
  return Math.round(pts * 100) / 100;
}

export function waveProgress(now, waveStartMs) {
  return Math.min(1, Math.max(0, (now - waveStartMs) / WAVE_DURATION_MS));
}
