// Bot managers — designed to feel like a human, not a spreadsheet.
// Drafting: value-based with human noise. Lineups: best projected starters
// with occasional "gut call" swaps. Waivers: opportunistic pickups.

import { DEFAULT_LINEUP } from "./constants.js";

// Pick for a bot given the board. Humans don't draft pure ADP:
// - mostly take best available near ADP
// - reach ~15% of the time (fanboy pick within next ~8)
// - respect roster needs increasingly in later rounds
export function botDraftPick(available, roster, round, totalRounds, lineup = DEFAULT_LINEUP) {
  const needs = rosterNeeds(roster, lineup);
  const sorted = [...available].sort((a, b) => (a.adp ?? 999) - (b.adp ?? 999));
  const lateSeason = round / totalRounds;
  // Filter by need in late rounds (don't draft a 4th QB)
  let pool = sorted;
  if (lateSeason > 0.4) {
    const needed = sorted.filter(p => needs[basePos(p.pos)] > 0 || needs.FLEX > 0);
    if (needed.length) pool = needed;
  }
  const window = pool.slice(0, 8);
  const r = Math.random();
  if (r < 0.6) return window[0];                                  // chalk
  if (r < 0.85) return window[Math.min(1 + Math.floor(Math.random() * 2), window.length - 1)]; // slight slide
  return window[Math.floor(Math.random() * window.length)];       // the reach
}

function basePos(pos) { return pos === "DST" ? "DST" : pos; }

function rosterNeeds(roster, lineup) {
  const counts = {};
  for (const p of roster) counts[basePos(p.pos)] = (counts[basePos(p.pos)] || 0) + 1;
  const needs = {};
  for (const [slot, n] of Object.entries(lineup)) {
    if (slot === "BE" || slot === "FLEX") continue;
    needs[slot] = Math.max(0, n + 1 - (counts[slot] || 0)); // want starters + 1 depth
  }
  needs.FLEX = Math.max(0, 2 - ((counts.RB || 0) + (counts.WR || 0) - 4));
  return needs;
}

// Set a bot lineup from projections; 10% of the time it "plays a hunch"
export function botSetLineup(roster, projections, lineup = DEFAULT_LINEUP) {
  const byPos = {};
  for (const p of roster) {
    const pos = basePos(p.pos);
    (byPos[pos] = byPos[pos] || []).push(p);
  }
  for (const pos of Object.keys(byPos))
    byPos[pos].sort((a, b) => (projections[b.id] || 0) - (projections[a.id] || 0));
  const starters = [];
  const used = new Set();
  for (const [slot, n] of Object.entries(lineup)) {
    if (slot === "BE") continue;
    for (let i = 0; i < n; i++) {
      const pool = slot === "FLEX"
        ? [...(byPos.RB || []), ...(byPos.WR || []), ...(byPos.TE || [])]
        : byPos[slot] || [];
      const candidates = pool.filter(p => !used.has(p.id));
      if (!candidates.length) continue;
      candidates.sort((a, b) => (projections[b.id] || 0) - (projections[a.id] || 0));
      let pick = candidates[0];
      if (Math.random() < 0.1 && candidates.length > 1) pick = candidates[1]; // gut call
      used.add(pick.id);
      starters.push({ slotType: slot, playerId: pick.id });
    }
  }
  const bench = roster.filter(p => !used.has(p.id)).map(p => ({ slotType: "BE", playerId: p.id }));
  return [...starters, ...bench];
}

export const BOT_NAMES = [
  "Gridiron Greta", "Coach Bot Belichick", "Auto Andy", "Sim City Sam",
  "Playbook Pat", "Draft Machine Dana", "Two-Minute Tony", "Redzone Rita",
  "Clock Manager Carl", "Hail Mary Harriet", "Blitz Bot Benny", "Checkdown Chuck",
];
export function randomBotName(taken = []) {
  const open = BOT_NAMES.filter(n => !taken.includes(n));
  return open[Math.floor(Math.random() * open.length)] || "Bot " + Math.floor(Math.random() * 999);
}
