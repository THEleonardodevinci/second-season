import { POSITION_COLORS } from "../lib/constants.js";
import { teamForPick } from "../lib/snakeDraft.js";

// The classic fantasy-app squares board: one column per team, one row per
// round, each filled square colored by position with player + drafting team.
export default function SquaresBoard({ teams, picks, rounds, onOpenPlayer, playersById = {} }) {
  const n = teams.length;
  const byPickNum = Object.fromEntries(picks.map(p => [p.pickNumber, p]));
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="squares-grid" style={{ gridTemplateColumns: `44px repeat(${n}, minmax(92px, 1fr))`, minWidth: n * 100 + 44 }}>
        <div />
        {teams.map(t => (
          <div key={t.id} className="muted" style={{ fontSize: "0.72rem", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {t.teamName}
          </div>
        ))}
        {Array.from({ length: rounds }, (_, r) => (
          <RoundRow key={r} r={r} n={n} teams={teams} byPickNum={byPickNum}
            onOpenPlayer={onOpenPlayer} playersById={playersById} />
        ))}
      </div>
    </div>
  );
}

function RoundRow({ r, n, teams, byPickNum, onOpenPlayer, playersById }) {
  return (
    <>
      <div className="digits muted" style={{ alignSelf: "center", fontSize: "0.8rem" }}>R{r + 1}</div>
      {Array.from({ length: n }, (_, col) => {
        // Which overall pick lands on (round r, column col)? Invert snake order.
        const slotOfCol = teams[col]?.slot ?? col;
        const idxInRound = r % 2 === 0 ? slotOfCol : n - 1 - slotOfCol;
        const overall = r * n + idxInRound;
        const pick = byPickNum[overall];
        if (!pick) return <div key={col} className="square empty digits">#{overall + 1}</div>;
        return (
          <div key={col} className="square" style={{ background: POSITION_COLORS[pick.pos] || "#555", cursor: "pointer" }}
            onClick={() => onOpenPlayer(playersById[pick.playerId] || { id: pick.playerId, name: pick.playerName, pos: pick.pos, nflTeam: pick.nflTeam })}>
            <span className="sq-name">{pick.playerName}</span>
            <span className="sq-meta">{pick.pos} · {pick.nflTeam}</span>
          </div>
        );
      })}
    </>
  );
}
