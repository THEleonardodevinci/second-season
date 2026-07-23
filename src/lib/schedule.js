import { REGULAR_SEASON_WEEKS, PLAYOFF_TEAMS } from "./constants.js";

// Round-robin scheduler with byes.
// For N teams over 14 weeks: cycle a standard circle-method round robin.
// If N is even, everyone plays every week of a cycle; byes are injected
// deliberately (one shared bye window) so every team gets 1 bye.
// Returns: weeks[] -> [{home, away}] plus byes[] (team slots on bye).
export function buildSchedule(teamIds, opts = {}) {
  const weeks = [];
  const n = teamIds.length;
  const byeWeeks = opts.byeWeeks || pickByeWeeks(n); // e.g. weeks 6 & 9
  const rot = [...teamIds];
  // circle method: fix rot[0], rotate the rest
  const roundRobin = [];
  const rounds = n - 1;
  for (let r = 0; r < rounds; r++) {
    const games = [];
    for (let i = 0; i < n / 2; i++) {
      const a = rot[i], b = rot[n - 1 - i];
      games.push(r % 2 === 0 ? { home: a, away: b } : { home: b, away: a });
    }
    roundRobin.push(games);
    rot.splice(1, 0, rot.pop());
  }
  let rrIdx = 0;
  for (let w = 1; w <= REGULAR_SEASON_WEEKS; w++) {
    if (byeWeeks.has(w)) {
      // split the league: half on bye, half plays (pairs pulled from next RR round)
      const games = roundRobin[rrIdx % rounds];
      const playing = games.slice(0, Math.floor(games.length / 2));
      const byeTeams = games.slice(Math.floor(games.length / 2)).flatMap(g => [g.home, g.away]);
      weeks.push({ week: w, games: playing, byes: byeTeams });
      rrIdx++;
    } else {
      weeks.push({ week: w, games: roundRobin[rrIdx % rounds], byes: [] });
      rrIdx++;
    }
  }
  return weeks;
}

function pickByeWeeks(n) {
  // Two mid-season bye windows keeps every team to ~1 bye in an 8/10-team league
  return new Set([6, 9]);
}

// Standings: sort by record, tiebreak head-to-head, then points-for.
export function computeStandings(teams, results) {
  const table = teams.map(t => ({ id: t, w: 0, l: 0, tie: 0, pf: 0, pa: 0 }));
  const byId = Object.fromEntries(table.map(r => [r.id, r]));
  const h2h = {}; // h2h[a][b] = wins by a over b
  for (const g of results) {
    const A = byId[g.home], B = byId[g.away];
    if (!A || !B) continue;
    A.pf += g.homeScore; A.pa += g.awayScore;
    B.pf += g.awayScore; B.pa += g.homeScore;
    h2h[g.home] = h2h[g.home] || {}; h2h[g.away] = h2h[g.away] || {};
    if (g.homeScore > g.awayScore) { A.w++; B.l++; h2h[g.home][g.away] = (h2h[g.home][g.away] || 0) + 1; }
    else if (g.awayScore > g.homeScore) { B.w++; A.l++; h2h[g.away][g.home] = (h2h[g.away][g.home] || 0) + 1; }
    else { A.tie++; B.tie++; }
  }
  table.sort((a, b) => {
    if (b.w !== a.w) return b.w - a.w;
    const aOverB = h2h[a.id]?.[b.id] || 0, bOverA = h2h[b.id]?.[a.id] || 0;
    if (aOverB !== bOverA) return bOverA - aOverB;      // head-to-head tiebreaker
    return b.pf - a.pf;                                  // then points-for
  });
  return table;
}

// Seed top 8 into a 3-week bracket: W15 QF, W16 SF, W17 Championship.
export function seedPlayoffs(standings) {
  const seeds = standings.slice(0, PLAYOFF_TEAMS).map(r => r.id);
  return {
    week15: [
      { home: seeds[0], away: seeds[7] }, { home: seeds[3], away: seeds[4] },
      { home: seeds[1], away: seeds[6] }, { home: seeds[2], away: seeds[5] },
    ],
    week16: [], // filled from W15 winners: (1v8 winner) vs (4v5 winner), etc.
    week17: [],
  };
}

export function advanceBracket(bracket, weekResults, fromWeek) {
  const winners = weekResults.map(g => (g.homeScore >= g.awayScore ? g.home : g.away));
  if (fromWeek === 15) bracket.week16 = [
    { home: winners[0], away: winners[1] }, { home: winners[2], away: winners[3] },
  ];
  if (fromWeek === 16) bracket.week17 = [{ home: winners[0], away: winners[1] }];
  return bracket;
}
