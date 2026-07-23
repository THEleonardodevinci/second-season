import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { collection, doc, getDoc, getDocs, updateDoc } from "firebase/firestore";
import { db } from "../firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import {
  watchLeague, watchTeams, watchAudit, claimWaiver, removePlayer, adjustPlayerPoints,
  ensureLeagueSchedule,
} from "../lib/leagueService.js";
import { scoreStatLine } from "../lib/scoring.js";
import { pointsAt, waveProgress } from "../lib/wave.js";
import { computeStandings } from "../lib/schedule.js";
import { POSITION_COLORS, COMMISH_MODES, ROSTER_SLOT_ORDER, SLOT_LABELS } from "../lib/constants.js";
import PlayerProfileModal from "../components/PlayerProfileModal.jsx";
import NflScheduleView from "../components/NflScheduleView.jsx";

// The in-season hub: Versus · Schedule · My Roster · Waivers · Standings · Log
export default function LeagueHome() {
  const { leagueId } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [league, setLeague] = useState(null);
  const [teams, setTeams] = useState([]);
  const [players, setPlayers] = useState([]);
  const [wave, setWave] = useState(null);
  const [weekStats, setWeekStats] = useState({});     // { [week]: { [pid]: statline } }
  const [audit, setAudit] = useState([]);
  const [tab, setTab] = useState("versus");
  const [openPlayer, setOpenPlayer] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => watchLeague(leagueId, setLeague), [leagueId]);
  useEffect(() => watchTeams(leagueId, setTeams), [leagueId]);
  useEffect(() => watchAudit(leagueId, setAudit), [leagueId]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 2500); return () => clearInterval(t); }, []);

  // The league page is for the in-season/playoffs/done world. Before that,
  // send people to the draft room — that's where the waiting room, board
  // review, and live draft all live.
  useEffect(() => {
    if (league && ["filling", "reviewing", "drafting"].includes(league.status)) {
      nav(`/draft/${leagueId}`, { replace: true });
    }
  }, [league?.status, leagueId]); // eslint-disable-line

  // Self-heal: leagues whose draft finished before schedule generation was
  // wired up (or that somehow otherwise ended up without one) get one built
  // now. No-ops instantly if a schedule already exists.
  useEffect(() => {
    if (league && ["inseason", "playoffs"].includes(league.status) &&
        (!league.schedule || league.schedule.length === 0)) {
      ensureLeagueSchedule(leagueId).catch(() => {});
    }
  }, [league?.status, league?.schedule, leagueId]); // eslint-disable-line

  useEffect(() => {
    if (!league?.scenarioId) return;
    getDocs(collection(db, "scenarios", league.scenarioId, "players"))
      .then(s => setPlayers(s.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, [league?.scenarioId]);

  useEffect(() => {   // completed week stats + live wave doc
    if (!league?.scenarioId) return;
    (async () => {
      const stats = {};
      for (let w = 1; w <= (league.currentWeek || 1); w++) {
        const snap = await getDoc(doc(db, "scenarios", league.scenarioId, "weeks", String(w)));
        if (snap.exists()) stats[w] = snap.data().stats;
      }
      setWeekStats(stats);
      if (league.waveWeek) {
        const wsnap = await getDoc(doc(db, "waves", `${league.scenarioId}_w${league.waveWeek}`));
        if (wsnap.exists()) setWave(wsnap.data());
      }
    })();
  }, [league?.scenarioId, league?.currentWeek, league?.waveWeek]);

  const playersById = useMemo(() => Object.fromEntries(players.map(p => [p.id, p])), [players]);
  if (!league) return <div className="page"><p className="muted">Loading league…</p></div>;

  const myTeam = teams.find(t => t.ownerUid === user?.uid);
  const week = league.currentWeek || 1;
  const isCommish = league.commissionerUid === user?.uid;
  const canAdjust = isCommish && league.commissionerMode === COMMISH_MODES.SPECTATING;

  // Live points for a player this week: wave in progress -> burst plan; else final
  function livePoints(pid) {
    if (wave && wave.week === week && wave.plans?.[pid])
      return pointsAt(now, wave.startedAt, wave.plans[pid], wave.finals[pid] ?? 0);
    const line = weekStats[week]?.[pid];
    return line ? scoreStatLine(line, league.scoring) : 0;
  }
  function teamPoints(team) {
    const lineup = team.lineupSlots || defaultSlots(team, playersById, league.lineup);
    return lineup.filter(s => s.slotType !== "BE" && s.playerId)
      .reduce((sum, s) => sum + livePoints(s.playerId), 0);
  }

  const schedule = league.schedule || [];
  const thisWeek = schedule.find(w => w.week === week);
  const myGame = thisWeek?.games.find(g => g.home === myTeam?.id || g.away === myTeam?.id);
  const results = league.results || [];
  const standings = computeStandings(teams.map(t => t.id), results);
  const waveLive = wave && wave.week === week && waveProgress(now, wave.startedAt) < 1;

  const rosteredIds = new Set(teams.flatMap(t => t.roster || []));
  const freeAgents = players.filter(p => !rosteredIds.has(p.id));

  return (
    <div className="page">
      <h1>{league.name || league.label}</h1>
      <div className="chyron">
        <span className="digits">WK {week}</span>
        {waveLive ? (
          <>
            <span style={{ color: "var(--turf)" }}>● SCORE WAVE LIVE</span>
            <span className="digits">{Math.round(waveProgress(now, wave.startedAt) * 100)}%</span>
            <span className="muted">Points are landing across the hour — refresh nothing, just watch.</span>
          </>
        ) : (
          <span className="muted">{league.status === "playoffs" ? "Playoffs" : "Regular season"} · a week lasts 3 real days</span>
        )}
      </div>

      <div className="tabs">
        {["versus", "schedule", "nfl", "roster", "waivers", "standings", "log"].map(t => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {{ versus: "Versus", schedule: "Schedule", nfl: "NFL Schedule", roster: "My roster", waivers: "Waivers", standings: "Standings", log: "Audit log" }[t]}
          </button>
        ))}
      </div>

      {tab === "versus" && (
        <VersusTab myTeam={myTeam} game={myGame} teams={teams} playersById={playersById}
          livePoints={livePoints} teamPoints={teamPoints} lineupOf={t => t.lineupSlots || defaultSlots(t, playersById, league.lineup)}
          onOpenPlayer={setOpenPlayer} waveLive={waveLive} />
      )}

      {tab === "schedule" && (
        <div className="card">
          {schedule.length === 0 && <p className="muted">Schedule generates when the season starts.</p>}
          {schedule.map(w => (
            <div key={w.week} style={{ marginBottom: "0.75rem" }}>
              <h3>Week {w.week}{w.byes?.length ? <span className="tag" style={{ marginLeft: 8 }}>byes: {w.byes.map(id => teams.find(t => t.id === id)?.teamName).join(", ")}</span> : null}</h3>
              {w.games.map((g, i) => (
                <div key={i} className="muted">
                  {teams.find(t => t.id === g.away)?.teamName} @ {teams.find(t => t.id === g.home)?.teamName}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {tab === "nfl" && <NflScheduleView scenarioId={league.scenarioId} />}

      {tab === "roster" && myTeam && (
        <RosterTab league={league} team={myTeam} playersById={playersById}
          livePoints={livePoints} onOpenPlayer={setOpenPlayer} />
      )}

      {tab === "waivers" && (
        <WaiversTab freeAgents={freeAgents} myTeam={myTeam} leagueId={league.id}
          onOpenPlayer={setOpenPlayer} playersById={playersById} />
      )}

      {tab === "standings" && (
        <div className="card">
          <table>
            <thead><tr><th>#</th><th>Team</th><th>W</th><th>L</th><th>PF</th><th>PA</th>{isCommish && <th />}</tr></thead>
            <tbody>
              {standings.map((r, i) => {
                const t = teams.find(t => t.id === r.id);
                return (
                  <tr key={r.id}>
                    <td className="digits">{i + 1}</td>
                    <td>{t?.isBot ? "🤖 " : ""}{t?.teamName}</td>
                    <td className="digits">{r.w}</td><td className="digits">{r.l}</td>
                    <td className="digits">{r.pf.toFixed(1)}</td><td className="digits">{r.pa.toFixed(1)}</td>
                    {isCommish && <td><button className="danger" onClick={() => removePlayer(league.id, user, t.id, t.teamName)}>Remove</button></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted" style={{ marginTop: "0.5rem" }}>Top 8 make the playoffs after week 14. Ties break on head-to-head, then points for. Playoffs run weeks 15–17.</p>
        </div>
      )}

      {tab === "log" && (
        <div className="card">
          <h3>Commissioner audit log</h3>
          <p className="muted">Every commissioner action is recorded here and visible to the whole league.</p>
          {canAdjust && <AdjustPoints league={league} user={user} week={week} players={players} />}
          {audit.length === 0 && <p className="muted">No actions yet.</p>}
          {audit.map((a, i) => (
            <div key={i} style={{ borderBottom: "1px solid var(--line)", padding: "0.4rem 0" }}>
              <span className="tag">{a.action}</span> {a.detail}
              <span className="muted"> — {a.byName}</span>
            </div>
          ))}
        </div>
      )}

      <PlayerProfileModal player={openPlayer} scoring={league.scoring}
        weekStats={openPlayer ? collectPlayerWeeks(openPlayer.id, weekStats) : {}}
        onClose={() => setOpenPlayer(null)} />
    </div>
  );
}

function collectPlayerWeeks(pid, weekStats) {
  const out = {};
  for (const [w, stats] of Object.entries(weekStats)) if (stats[pid]) out[w] = stats[pid];
  return out;
}

function defaultSlots(team, playersById, lineup) {
  // Always render QB, RB, RB, WR, WR, TE, FLEX, D/ST, K, then bench — the
  // canonical ROSTER_SLOT_ORDER — no matter what order the lineup object's
  // keys happen to be in.
  const slots = [];
  const roster = (team.roster || []).map(id => playersById[id]).filter(Boolean);
  const used = new Set();
  for (const slotType of ROSTER_SLOT_ORDER) {
    if (slotType === "BE") continue;   // bench is whatever's left, handled below
    const n = (lineup || {})[slotType] || 0;
    for (let i = 0; i < n; i++) {
      const pool = slotType === "FLEX" ? roster.filter(p => ["RB", "WR", "TE"].includes(p.pos))
        : roster.filter(p => p.pos === slotType);
      const pick = pool.find(p => !used.has(p.id));
      if (pick) { used.add(pick.id); slots.push({ slotType, playerId: pick.id }); }
      else slots.push({ slotType, playerId: null });
    }
  }
  for (const p of roster) if (!used.has(p.id)) slots.push({ slotType: "BE", playerId: p.id });
  return slots;
}

function VersusTab({ myTeam, game, teams, playersById, livePoints, teamPoints, lineupOf, onOpenPlayer, waveLive }) {
  if (!myTeam) return <p className="muted">You're spectating this league.</p>;
  if (!game) return <div className="card"><p className="muted">Bye week — enjoy the rest. Scout waivers while everyone else sweats.</p></div>;
  const opp = teams.find(t => t.id === (game.home === myTeam.id ? game.away : game.home));
  const mine = lineupOf(myTeam).filter(s => s.slotType !== "BE");
  const theirs = lineupOf(opp).filter(s => s.slotType !== "BE");
  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <h2>{myTeam.teamName}</h2>
        <span className="digits" style={{ fontSize: "1.8rem", color: "var(--amber)" }}>
          {teamPoints(myTeam).toFixed(1)} — {teamPoints(opp).toFixed(1)}
        </span>
        <h2>{opp?.teamName}</h2>
      </div>
      <table>
        <thead><tr><th>You</th><th style={{ textAlign: "right" }}>Pts</th><th style={{ width: 30 }} /><th style={{ textAlign: "right" }}>Pts</th><th style={{ textAlign: "right" }}>Them</th></tr></thead>
        <tbody>
          {mine.map((s, i) => {
            const p = playersById[s.playerId], o = playersById[theirs[i]?.playerId];
            return (
              <tr key={i}>
                <td onClick={() => p && onOpenPlayer(p)} style={{ cursor: "pointer" }}>
                  {p ? <><span className="pos-pill" style={{ background: POSITION_COLORS[p.pos] }}>{SLOT_LABELS[s.slotType] || s.slotType}</span> {p.name}</> : <span className="muted">Empty</span>}
                </td>
                <td className={"digits" + (waveLive ? " burst" : "")} style={{ textAlign: "right" }}>{p ? livePoints(p.id).toFixed(1) : "—"}</td>
                <td className="muted" style={{ textAlign: "center" }}>·</td>
                <td className={"digits" + (waveLive ? " burst" : "")} style={{ textAlign: "right" }}>{o ? livePoints(o.id).toFixed(1) : "—"}</td>
                <td onClick={() => o && onOpenPlayer(o)} style={{ textAlign: "right", cursor: "pointer" }}>
                  {o ? <>{o.name} <span className="pos-pill" style={{ background: POSITION_COLORS[o.pos] }}>{SLOT_LABELS[theirs[i].slotType] || theirs[i].slotType}</span></> : <span className="muted">Empty</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RosterTab({ league, team, playersById, livePoints, onOpenPlayer }) {
  const [slots, setSlots] = useState(team.lineupSlots || defaultSlots(team, playersById, league.lineup));
  const [moving, setMoving] = useState(null); // index of slot being moved
  async function save(next) {
    setSlots(next);
    await updateDoc(doc(db, "leagues", league.id, "teams", team.id), { lineupSlots: next });
  }
  function tapSlot(i) {
    if (moving == null) { setMoving(i); return; }
    const next = slots.map(s => ({ ...s }));
    const a = next[moving], b = next[i];
    // swap players if positions are compatible with each slot
    const pa = playersById[a.playerId], pb = playersById[b.playerId];
    if (fits(pb, a.slotType) && fits(pa, b.slotType)) {
      [a.playerId, b.playerId] = [b.playerId, a.playerId];
      save(next);
    }
    setMoving(null);
  }
  return (
    <div className="card">
      <p className="muted">Tap a player, then tap where to move them — bench to starter, starter to bench, or swap two slots.</p>
      {slots.map((s, i) => {
        const p = playersById[s.playerId];
        return (
          <div key={i} onClick={() => tapSlot(i)}
            style={{ display: "flex", gap: "0.6rem", alignItems: "center", padding: "0.45rem 0.5rem", borderRadius: 8, cursor: "pointer", background: moving === i ? "var(--booth-2)" : "transparent", borderBottom: "1px solid var(--line)" }}>
            <span className="pos-pill" style={{ background: POSITION_COLORS[s.slotType], minWidth: 40, textAlign: "center" }}>{SLOT_LABELS[s.slotType] || s.slotType}</span>
            {p ? (
              <>
                <span onClick={e => { e.stopPropagation(); onOpenPlayer(p); }}>{p.name}</span>
                <span className="muted">{p.nflTeam}</span>
                <span className="digits" style={{ marginLeft: "auto" }}>{livePoints(p.id).toFixed(1)}</span>
              </>
            ) : <span className="muted">Empty</span>}
          </div>
        );
      })}
    </div>
  );
}
function fits(player, slotType) {
  if (!player) return true;
  if (slotType === "BE") return true;
  if (slotType === "FLEX") return ["RB", "WR", "TE"].includes(player.pos);
  return player.pos === slotType;
}

function WaiversTab({ freeAgents, myTeam, leagueId, onOpenPlayer, playersById }) {
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState("ALL");
  const [dropId, setDropId] = useState("");
  const list = freeAgents
    .filter(p => pos === "ALL" || p.pos === pos)
    .filter(p => !search || p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (a.adp ?? 999) - (b.adp ?? 999));
  return (
    <div className="card">
      <p className="muted">Waivers are instant — submit a claim and the player is yours immediately. Undrafted players land here automatically.</p>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
        <input placeholder="Search free agents…" value={search} onChange={e => setSearch(e.target.value)} style={{ flex: 2, minWidth: 150 }} />
        <select value={pos} onChange={e => setPos(e.target.value)} style={{ flex: 1 }}>
          {["ALL", "QB", "RB", "WR", "TE", "K", "DST"].map(p => <option key={p}>{p}</option>)}
        </select>
        <select value={dropId} onChange={e => setDropId(e.target.value)} style={{ flex: 2, minWidth: 150 }}>
          <option value="">Drop: nobody (open slot)</option>
          {(myTeam?.roster || []).map(id => <option key={id} value={id}>Drop: {playersById[id]?.name}</option>)}
        </select>
      </div>
      <table>
        <thead><tr><th>Player</th><th>Pos</th><th>Team</th><th>ADP</th><th /></tr></thead>
        <tbody>
          {list.slice(0, 80).map(p => (
            <tr key={p.id}>
              <td onClick={() => onOpenPlayer(p)} style={{ cursor: "pointer" }}>{p.name}</td>
              <td><span className="pos-pill" style={{ background: POSITION_COLORS[p.pos] }}>{p.pos}</span></td>
              <td className="muted">{p.nflTeam}</td>
              <td className="digits">{p.adp ?? "—"}</td>
              <td><button disabled={!myTeam} onClick={() => claimWaiver(leagueId, myTeam.id, p, dropId || null).catch(e => alert(e.message))}>Claim</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AdjustPoints({ league, user, week, players }) {
  const [pid, setPid] = useState("");
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState("");
  return (
    <div className="card raised">
      <h3>Adjust player points (spectating commissioner)</h3>
      <div className="grid-3">
        <div><label>Player</label>
          <select value={pid} onChange={e => setPid(e.target.value)}>
            <option value="">Select…</option>
            {players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>
        <div><label>Points (+/−)</label><input type="number" step="0.1" value={delta} onChange={e => setDelta(Number(e.target.value))} /></div>
        <div><label>Reason (logged publicly)</label><input value={reason} onChange={e => setReason(e.target.value)} /></div>
      </div>
      <button style={{ marginTop: "0.75rem" }} disabled={!pid || !delta}
        onClick={() => adjustPlayerPoints(league.id, user, week, pid, delta, reason)}>
        Apply adjustment
      </button>
    </div>
  );
}
