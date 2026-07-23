import { POSITION_COLORS } from "../lib/constants.js";
import { scoreStatLine } from "../lib/scoring.js";

// The one player profile used EVERYWHERE a player is tapped:
// draft board, rosters, versus, waivers. Name, picture, week-by-week stats.
export default function PlayerProfileModal({ player, weekStats = {}, scoring, onClose }) {
  if (!player) return null;
  const weeks = Object.keys(weekStats).map(Number).sort((a, b) => a - b);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
          <div style={{
            width: 72, height: 72, borderRadius: "50%", overflow: "hidden",
            background: POSITION_COLORS[player.pos] || "#444", flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "var(--font-display)", fontSize: "1.6rem", fontWeight: 700,
          }}>
            {player.imageUrl
              ? <img src={player.imageUrl} alt={player.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              : player.name?.split(" ").map(w => w[0]).join("")}
          </div>
          <div>
            <h2 style={{ margin: 0 }}>{player.name}</h2>
            <span className="pos-pill" style={{ background: POSITION_COLORS[player.pos] }}>{player.pos}</span>
            <span className="muted" style={{ marginLeft: 8 }}>{player.nflTeam}</span>
            {player.adp != null && <span className="tag" style={{ marginLeft: 8 }}>ADP {player.adp}</span>}
          </div>
        </div>
        <h3 style={{ marginTop: "1.25rem" }}>Week by week</h3>
        {weeks.length === 0 ? (
          <p className="muted">No games played yet in this scenario. Stats land here after each week's sim.</p>
        ) : (
          <table>
            <thead><tr><th>Wk</th><th>Stat line</th><th style={{ textAlign: "right" }}>Pts</th></tr></thead>
            <tbody>
              {weeks.map(w => (
                <tr key={w}>
                  <td className="digits">{w}</td>
                  <td className="muted" style={{ fontSize: "0.82rem" }}>{formatLine(weekStats[w])}</td>
                  <td className="digits" style={{ textAlign: "right" }}>{scoreStatLine(weekStats[w], scoring).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button className="ghost" style={{ marginTop: "1rem" }} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

function formatLine(s = {}) {
  const bits = [];
  if (s.passYd) bits.push(`${s.passYd} pass yds`);
  if (s.passTD) bits.push(`${s.passTD} pass TD`);
  if (s.passInt) bits.push(`${s.passInt} INT`);
  if (s.rushYd) bits.push(`${s.rushYd} rush yds`);
  if (s.rushTD) bits.push(`${s.rushTD} rush TD`);
  if (s.rec) bits.push(`${s.rec} rec`);
  if (s.recYd) bits.push(`${s.recYd} rec yds`);
  if (s.recTD) bits.push(`${s.recTD} rec TD`);
  if (s.fgMade) bits.push(`${s.fgMade} FG`);
  if (s.dstSack) bits.push(`${s.dstSack} sacks`);
  return bits.join(" · ") || "—";
}
