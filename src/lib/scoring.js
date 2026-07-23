import { DEFAULT_SCORING } from "./constants.js";

// A stat line is a raw object from the Madden sim, e.g.
// { passYd: 312, passTD: 3, passInt: 1, rushYd: 12, ... }
// Scoring settings map each stat key to points-per-unit.
export function scoreStatLine(statLine = {}, scoring = DEFAULT_SCORING) {
  let pts = 0;
  for (const [k, v] of Object.entries(statLine)) {
    if (scoring[k] != null && typeof v === "number") pts += scoring[k] * v;
  }
  return Math.round(pts * 100) / 100;
}

// Team total for a lineup: sum starters only (bench "BE" excluded)
export function scoreLineup(lineupSlots, playerStats, scoring) {
  let total = 0;
  for (const slot of lineupSlots) {
    if (slot.slotType === "BE" || !slot.playerId) continue;
    total += scoreStatLine(playerStats[slot.playerId], scoring);
  }
  return Math.round(total * 100) / 100;
}
