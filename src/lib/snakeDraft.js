// Snake draft math. Teams are 0-indexed by draft slot.
// Round 1: 0..N-1, Round 2: N-1..0, etc.

export function totalPicks(numTeams, rounds) { return numTeams * rounds; }

// Which team owns overall pick `p` (0-indexed)?
export function teamForPick(p, numTeams) {
  const round = Math.floor(p / numTeams);
  const idx = p % numTeams;
  return round % 2 === 0 ? idx : numTeams - 1 - idx;
}

// All overall pick numbers for a given team slot
export function picksForTeam(slot, numTeams, rounds) {
  const out = [];
  for (let r = 0; r < rounds; r++) {
    const idx = r % 2 === 0 ? slot : numTeams - 1 - slot;
    out.push(r * numTeams + idx);
  }
  return out;
}

export function roundAndPick(p, numTeams) {
  return { round: Math.floor(p / numTeams) + 1, pickInRound: (p % numTeams) + 1 };
}

// Rounds = total lineup slots (starters + bench)
export function roundsForLineup(lineup) {
  return Object.values(lineup).reduce((a, b) => a + b, 0);
}
