import { useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";
import { NFL_TEAMS } from "../lib/constants.js";

// The real NFL schedule for a scenario's season — who's actually playing
// whom in the Madden sim, separate from anyone's fantasy "Versus" matchup.
// Handy during a draft (check a player's NFL team's schedule/bye) and during
// the season (see the week's real games).
export default function NflScheduleView({ scenarioId }) {
  const [weeks, setWeeks] = useState(null);
  const [week, setWeek] = useState(1);
  const [teamFilter, setTeamFilter] = useState("ALL");

  useEffect(() => {
    if (!scenarioId) return;
    getDocs(collection(db, "scenarios", scenarioId, "nflSchedule")).then(snap => {
      const byWeek = {};
      snap.docs.forEach(d => { byWeek[d.id] = d.data(); });
      setWeeks(byWeek);
      const first = Object.keys(byWeek).map(Number).sort((a, b) => a - b)[0];
      if (first) setWeek(first);
    });
  }, [scenarioId]);

  const teams = useMemo(() => {
    if (!weeks) return [];
    const set = new Set();
    Object.values(weeks).forEach(w => {
      (w.games || []).forEach(g => { set.add(g.home); set.add(g.away); });
      (w.byes || []).forEach(t => set.add(t));
    });
    return [...set].sort();
  }, [weeks]);

  if (!scenarioId) return <p className="muted">No scenario selected yet.</p>;
  if (weeks === null) return <p className="muted">Loading NFL schedule…</p>;
  if (Object.keys(weeks).length === 0) {
    return <p className="muted">No NFL schedule has been uploaded for this scenario yet — an admin can add it from the Admin panel.</p>;
  }

  const availableWeeks = Object.keys(weeks).map(Number).sort((a, b) => a - b);
  const data = weeks[String(week)] || { games: [], byes: [] };
  const games = teamFilter === "ALL" ? (data.games || [])
    : (data.games || []).filter(g => g.home === teamFilter || g.away === teamFilter);
  const onBye = (data.byes || []).includes(teamFilter);

  return (
    <div className="card">
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <select value={week} onChange={e => setWeek(Number(e.target.value))} style={{ maxWidth: 140 }}>
          {availableWeeks.map(w => <option key={w} value={w}>Week {w}</option>)}
        </select>
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="ALL">All teams</option>
          {teams.map(t => <option key={t} value={t}>{NFL_TEAMS[t] || t}</option>)}
        </select>
      </div>

      {teamFilter !== "ALL" && onBye && (
        <p className="muted">{NFL_TEAMS[teamFilter] || teamFilter} is on a bye in week {week}.</p>
      )}
      {games.length === 0 && !onBye && <p className="muted">No games found for this filter.</p>}

      {games.length > 0 && (
        <table>
          <thead><tr><th>Away</th><th /><th>Home</th></tr></thead>
          <tbody>
            {games.map((g, i) => (
              <tr key={i}>
                <td>{NFL_TEAMS[g.away] || g.away}</td>
                <td className="muted" style={{ textAlign: "center" }}>@</td>
                <td>{NFL_TEAMS[g.home] || g.home}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {teamFilter === "ALL" && data.byes?.length > 0 && (
        <p className="muted" style={{ marginTop: "0.5rem" }}>
          Bye week: {data.byes.map(t => NFL_TEAMS[t] || t).join(", ")}
        </p>
      )}
    </div>
  );
}
