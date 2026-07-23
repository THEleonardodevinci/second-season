import { useEffect, useState } from "react";
import { collection, onSnapshot, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "../firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import {
  createScenario, setActiveScenario, deactivateScenario, deleteScenario,
  uploadPlayers, inputWeekStats, saveWeekPlayerStat, startWave, advanceWeek, uploadNflSchedule,
  listLeagues, deleteLeague,
} from "../lib/adminService.js";
import { scoreStatLine } from "../lib/scoring.js";
import { DEFAULT_SCORING, STAT_LABELS, POSITION_COLORS, POSITION_STAT_FIELDS } from "../lib/constants.js";

// The master admin panel. Admins run the world:
// scenarios, player pools, weekly stat input, the score wave, week advancement.
export default function AdminPanel() {
  const { isAdmin } = useAuth();
  const [scenarios, setScenarios] = useState([]);
  const [sel, setSel] = useState("");
  const [busyId, setBusyId] = useState("");
  useEffect(() => onSnapshot(collection(db, "scenarios"),
    s => setScenarios(s.docs.map(d => ({ id: d.id, ...d.data() })))), []);

  if (!isAdmin) return <div className="page"><p style={{ color: "var(--flag)" }}>Admins only. Set users/&lt;uid&gt;.role = "admin" in Firestore to grant access.</p></div>;

  async function handleDelete(s) {
    const confirmed = window.confirm(
      `Delete "${s.name}" permanently? This removes its whole player pool, weekly stats, and NFL schedule. This can't be undone.`
    );
    if (!confirmed) return;
    setBusyId(s.id);
    try {
      await deleteScenario(s.id);
      if (sel === s.id) setSel("");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="page">
      <h1 style={{ color: "var(--flag)" }}>Admin panel</h1>

      <div className="card">
        <h3>Scenarios</h3>
        <p className="muted">A scenario is a full alternate universe: a player pool, a draft board with ADPs, and 17 weeks of simmed stats. Only one scenario should be active at a time — the lobby uses whichever one is. If more than one shows ACTIVE, deactivate the extras below.</p>
        <ScenarioCreator />
        <table>
          <thead><tr><th>Scenario</th><th>Season</th><th>Status</th><th /></tr></thead>
          <tbody>
            {scenarios.map(s => (
              <tr key={s.id} style={{ cursor: "pointer", background: sel === s.id ? "var(--booth-2)" : "" }} onClick={() => setSel(s.id)}>
                <td>{s.name}</td><td className="digits">{s.season}</td>
                <td>{s.active ? <span style={{ color: "var(--turf)" }}>● ACTIVE</span> : <span className="muted">idle</span>}</td>
                <td style={{ display: "flex", gap: "0.4rem", justifyContent: "flex-end" }}>
                  <button className="ghost" disabled={busyId === s.id}
                    onClick={e => { e.stopPropagation(); setActiveScenario(s.id); }}>
                    Make active
                  </button>
                  <button className="ghost" disabled={!s.active || busyId === s.id}
                    onClick={e => { e.stopPropagation(); deactivateScenario(s.id); }}>
                    Deactivate
                  </button>
                  <button className="danger" disabled={busyId === s.id}
                    onClick={e => { e.stopPropagation(); handleDelete(s); }}>
                    {busyId === s.id ? "Deleting…" : "Delete"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LeaguesManager scenarios={scenarios} />

      {sel && <>
        <PlayerUploader scenarioId={sel} />
        <NflScheduleUploader scenarioId={sel} />
        <QuickStatEntry scenarioId={sel} />
        <WeekStatInput scenarioId={sel} />
        <WaveControl scenarioId={sel} />
      </>}
    </div>
  );
}

// Every league remembers whichever scenario was active the moment it was
// created — permanently. Switching which scenario is active later does NOT
// retroactively fix leagues made earlier. This view exists to spot those
// stragglers (wrong or missing scenario) and delete them, which is the
// actual fix — not re-toggling scenario active status.
function LeaguesManager({ scenarios }) {
  const [leagues, setLeagues] = useState(null);
  const [busyId, setBusyId] = useState("");
  const scenarioById = Object.fromEntries(scenarios.map(s => [s.id, s]));

  const refresh = () => listLeagues().then(setLeagues);
  useEffect(() => { refresh(); }, []);

  async function handleDelete(l) {
    const label = l.name || l.label || l.id;
    if (!window.confirm(`Delete league "${label}" permanently? This removes its teams, picks, and history. This can't be undone.`)) return;
    setBusyId(l.id);
    try { await deleteLeague(l.id); await refresh(); }
    finally { setBusyId(""); }
  }

  return (
    <div className="card">
      <h3>Leagues</h3>
      <p className="muted">If a league's draft board is empty, check its Scenario column below — it might be pointing at a scenario that's missing or no longer active. Delete it here and a fresh one (public) or a new private league will pick up the right scenario.</p>
      {leagues === null && <p className="muted">Loading leagues…</p>}
      {leagues?.length === 0 && <p className="muted">No leagues exist yet.</p>}
      {leagues?.length > 0 && (
        <table>
          <thead><tr><th>League</th><th>Type</th><th>Status</th><th>Scenario</th><th /></tr></thead>
          <tbody>
            {leagues.map(l => {
              const scen = scenarioById[l.scenarioId];
              const scenarioLabel = scen ? `${scen.name}${scen.active ? " (active)" : ""}` :
                <span style={{ color: "var(--flag)" }}>missing ({l.scenarioId || "none"})</span>;
              return (
                <tr key={l.id}>
                  <td>{l.name || l.label}</td>
                  <td className="muted">{l.type}</td>
                  <td className="muted">{l.status}</td>
                  <td>{scenarioLabel}</td>
                  <td>
                    <button className="danger" disabled={busyId === l.id} onClick={() => handleDelete(l)}>
                      {busyId === l.id ? "Deleting…" : "Delete"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ScenarioCreator() {
  const [name, setName] = useState("");
  const [season, setSeason] = useState(2012);
  const [desc, setDesc] = useState("");
  return (
    <div className="grid-3" style={{ marginBottom: "1rem" }}>
      <div><label>Name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="2012 Replay" /></div>
      <div><label>Season</label><input type="number" value={season} onChange={e => setSeason(Number(e.target.value))} /></div>
      <div style={{ display: "flex", alignItems: "flex-end" }}>
        <button onClick={() => { createScenario(name, desc, season); setName(""); }} disabled={!name}>Create scenario</button>
      </div>
    </div>
  );
}

// Paste the real NFL schedule for the whole season in one shot — this is
// the actual team-vs-team matchups the Madden sim is playing out, separate
// from anyone's fantasy matchup. JSON keyed by week:
// { "1": { "games": [{"home":"DAL","away":"NYG"}], "byes": [] }, "2": {...} }
function NflScheduleUploader({ scenarioId }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="card">
      <h3>NFL schedule</h3>
      <p className="muted">Paste the season's real team matchups as JSON, keyed by week. This powers the "NFL Schedule" tab everyone sees in the draft room and league page — separate from fantasy matchups.</p>
      <textarea rows={6} value={text} onChange={e => setText(e.target.value)}
        placeholder='{"1": {"games": [{"home":"DAL","away":"NYG"},{"home":"MIN","away":"JAX"}], "byes": []}, "2": {"games": [...], "byes": ["MIN","JAX"]}}' />
      <button style={{ marginTop: "0.5rem" }} onClick={async () => {
        try { const parsed = JSON.parse(text.trim()); await uploadNflSchedule(scenarioId, parsed); setMsg(`Uploaded ${Object.keys(parsed).length} week(s) of NFL schedule.`); }
        catch (e) { setMsg("Parse error: " + e.message); }
      }}>Upload NFL schedule</button>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}

// Paste a JSON array or CSV: name,pos,nflTeam,adp,imageUrl
function PlayerUploader({ scenarioId }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [count, setCount] = useState(null);      // total players currently in this scenario
  const [byPos, setByPos] = useState({});

  const refreshCount = () => {
    getDocs(collection(db, "scenarios", scenarioId, "players")).then(snap => {
      setCount(snap.size);
      const tally = {};
      snap.forEach(d => { const pos = d.data().pos || "?"; tally[pos] = (tally[pos] || 0) + 1; });
      setByPos(tally);
    });
  };
  useEffect(refreshCount, [scenarioId]);

  function parse() {
    const trimmed = text.trim();
    if (trimmed.startsWith("[")) return JSON.parse(trimmed);
    const lines = trimmed.split("\n").filter(Boolean);
    const header = lines[0].split(",").map(h => h.trim());
    return lines.slice(1).map(line => {
      const cells = line.split(",").map(c => c.trim());
      const row = Object.fromEntries(header.map((h, i) => [h, cells[i]]));
      if (row.adp) row.adp = Number(row.adp);
      return row;
    });
  }
  return (
    <div className="card">
      <h3>Player pool & draft board</h3>
      {count === null ? (
        <p className="muted">Checking how many players are already loaded…</p>
      ) : count === 0 ? (
        <p className="muted">No players loaded yet for this scenario. If you ran <code>npm run seed</code>, make sure you selected the scenario it created above — running the script creates a brand-new scenario each time, so an older one can still be selected here instead.</p>
      ) : (
        <p className="muted">
          <strong style={{ color: "var(--turf)" }}>{count} players</strong> currently loaded —{" "}
          {Object.entries(byPos).sort().map(([pos, n]) => `${n} ${pos}`).join(" · ")}.
        </p>
      )}
      <p className="muted">Paste JSON or CSV (name,pos,nflTeam,adp,imageUrl) to add more. ADP defines the scenario draft board — commissioners can never touch it.</p>
      <textarea rows={6} value={text} onChange={e => setText(e.target.value)} placeholder='[{"name":"Adrian Peterson","pos":"RB","nflTeam":"MIN","adp":1}]' />
      <button style={{ marginTop: "0.5rem" }} onClick={async () => {
        try { const ps = parse(); await uploadPlayers(scenarioId, ps); setMsg(`${ps.length} players uploaded`); refreshCount(); }
        catch (e) { setMsg("Parse error: " + e.message); }
      }}>Upload players</button>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}

// Search a player by name, type their stats, save — one player at a time.
// Blank fields count as 0. Only the stat fields that matter for that
// player's position are shown. Saves merge into the week, so entering
// players one by one never wipes out anyone already saved for that week.
function QuickStatEntry({ scenarioId }) {
  const [week, setWeek] = useState(1);
  const [players, setPlayers] = useState([]);
  const [existingStats, setExistingStats] = useState({});
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getDocs(collection(db, "scenarios", scenarioId, "players")).then(snap =>
      setPlayers(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, [scenarioId]);

  const refreshExisting = () => {
    getDoc(doc(db, "scenarios", scenarioId, "weeks", String(week))).then(snap => {
      setExistingStats(snap.exists() ? (snap.data().stats || {}) : {});
    });
  };
  useEffect(refreshExisting, [scenarioId, week]);

  const filtered = search.trim()
    ? players.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).slice(0, 8)
    : [];

  function pickPlayer(p) {
    setSelected(p);
    setSearch(p.name);
    const existing = existingStats[p.id] || {};
    const fields = POSITION_STAT_FIELDS[p.pos] || Object.keys(DEFAULT_SCORING);
    const init = {};
    fields.forEach(f => { init[f] = existing[f] != null ? String(existing[f]) : ""; });
    setValues(init);
  }

  function clearSelection() {
    setSelected(null); setSearch(""); setValues({});
  }

  async function save() {
    if (!selected) return;
    setSaving(true);
    setMsg("");
    const statLine = {};
    for (const [k, raw] of Object.entries(values)) {
      const n = Number(raw);
      if (raw.trim() !== "" && !Number.isNaN(n) && n !== 0) statLine[k] = n;
    }
    try {
      await saveWeekPlayerStat(scenarioId, week, selected.id, statLine);
      setMsg(`Saved ${selected.name}'s week ${week} stats — ${scoreStatLine(statLine, DEFAULT_SCORING).toFixed(1)} pts on default scoring (each league still applies its own settings).`);
      clearSelection();
      refreshExisting();
    } catch (e) {
      setMsg("Error: " + e.message);
    }
    setSaving(false);
  }

  const fields = selected ? (POSITION_STAT_FIELDS[selected.pos] || Object.keys(DEFAULT_SCORING)) : [];
  const enteredCount = Object.keys(existingStats).length;

  return (
    <div className="card raised">
      <h3>Quick stat entry</h3>
      <p className="muted">Search a player, type their stats, save. Leave any field blank to count it as 0. Every league converts these raw stats into its own fantasy points automatically — you never enter points directly.</p>

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-end", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <div><label>Week</label>
          <input type="number" min="1" max="17" value={week} style={{ width: 90 }}
            onChange={e => { setWeek(Number(e.target.value)); clearSelection(); }} />
        </div>
        <span className="muted">{enteredCount} player{enteredCount === 1 ? "" : "s"} entered for week {week} so far</span>
      </div>

      <label>Player</label>
      <div style={{ position: "relative" }}>
        <input value={search} placeholder="Search by name…"
          onChange={e => { setSearch(e.target.value); setSelected(null); }} />
        {search && !selected && filtered.length > 0 && (
          <div className="card raised" style={{ position: "absolute", zIndex: 10, width: "100%", marginTop: 4, padding: "0.3rem", maxHeight: 260, overflowY: "auto" }}>
            {filtered.map(p => (
              <div key={p.id} style={{ padding: "0.4rem 0.5rem", cursor: "pointer", borderRadius: 6, display: "flex", alignItems: "center", gap: "0.5rem" }}
                onMouseDown={() => pickPlayer(p)}>
                <span className="pos-pill" style={{ background: POSITION_COLORS[p.pos] }}>{p.pos}</span>
                <span>{p.name}</span>
                <span className="muted">{p.nflTeam}</span>
                {existingStats[p.id] && <span className="tag" style={{ marginLeft: "auto", color: "var(--turf)" }}>already entered</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div style={{ marginTop: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem" }}>
            <span className="pos-pill" style={{ background: POSITION_COLORS[selected.pos] }}>{selected.pos}</span>
            <strong>{selected.name}</strong>
            <span className="muted">{selected.nflTeam}</span>
            <button className="ghost" onClick={clearSelection}>Change player</button>
          </div>
          <div className="grid-3">
            {fields.map(f => (
              <div key={f}>
                <label>{STAT_LABELS[f] || f}</label>
                <input type="number" placeholder="0" value={values[f] ?? ""}
                  onChange={e => setValues(v => ({ ...v, [f]: e.target.value }))} />
              </div>
            ))}
          </div>
          <button style={{ marginTop: "0.75rem" }} disabled={saving} onClick={save}>
            {saving ? "Saving…" : `Save ${selected.name}'s stats`}
          </button>
        </div>
      )}
      {msg && <p className="muted" style={{ marginTop: "0.5rem" }}>{msg}</p>}
    </div>
  );
}

// Weekly Madden sim results. JSON: { "playerId": { passYd: 312, passTD: 3 } }
// or CSV: playerId,passYd,passTD,rushYd,...
function WeekStatInput({ scenarioId }) {
  const [week, setWeek] = useState(1);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  function parse() {
    const trimmed = text.trim();
    if (trimmed.startsWith("{")) return JSON.parse(trimmed);
    const lines = trimmed.split("\n").filter(Boolean);
    const header = lines[0].split(",").map(h => h.trim());
    const out = {};
    for (const line of lines.slice(1)) {
      const cells = line.split(",").map(c => c.trim());
      const pid = cells[0];
      out[pid] = {};
      header.slice(1).forEach((h, i) => { const v = Number(cells[i + 1]); if (v) out[pid][h] = v; });
    }
    return out;
  }
  return (
    <div className="card">
      <h3>Bulk paste week stats (JSON/CSV)</h3>
      <p className="muted">For pasting a whole week at once instead of one player at a time above. After you sim the week in Madden, drop the numbers here. JSON keyed by player id, or CSV with playerId as the first column. This overwrites the whole week, including anything entered above.</p>
      <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end" }}>
        <div><label>Week</label><input type="number" min="1" max="17" value={week} onChange={e => setWeek(Number(e.target.value))} style={{ width: 90 }} /></div>
        <span className="muted">A week can't wave until every player's score is in.</span>
      </div>
      <textarea rows={6} value={text} onChange={e => setText(e.target.value)} style={{ marginTop: "0.5rem" }} />
      <button style={{ marginTop: "0.5rem" }} onClick={async () => {
        try { await inputWeekStats(scenarioId, week, parse()); setMsg(`Week ${week} stats saved`); }
        catch (e) { setMsg("Parse error: " + e.message); }
      }}>Save week {week} stats</button>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}

function WaveControl({ scenarioId }) {
  const [week, setWeek] = useState(1);
  const [msg, setMsg] = useState("");
  async function fire() {
    const snap = await getDoc(doc(db, "scenarios", scenarioId, "weeks", String(week)));
    if (!snap.exists()) { setMsg(`No stats saved for week ${week} yet — the wave can't start.`); return; }
    const stats = snap.data().stats;
    const finals = {};
    for (const [pid, line] of Object.entries(stats)) finals[pid] = scoreStatLine(line, DEFAULT_SCORING);
    await startWave(scenarioId, week, finals);
    setMsg(`Wave live for week ${week}. Scores land over the next hour.`);
  }
  return (
    <div className="card raised">
      <h3 style={{ color: "var(--amber)" }}>The score wave</h3>
      <p className="muted">Starts the 1-hour live scoring window for every league on this scenario. Points burst in randomly per player and land exactly on their true totals at the hour mark.</p>
      <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
        <div><label>Week</label><input type="number" min="1" max="17" value={week} onChange={e => setWeek(Number(e.target.value))} style={{ width: 90 }} /></div>
        <button onClick={fire}>Start wave</button>
        <button className="ghost" onClick={() => advanceWeek(scenarioId).then(() => setMsg("All leagues advanced one week."))}>Advance all leagues +1 week</button>
      </div>
      {msg && <p className="muted">{msg}</p>}
    </div>
  );
}
