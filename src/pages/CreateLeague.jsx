import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, where, limit, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { createPrivateLeague } from "../lib/leagueService.js";
import {
  DEFAULT_SCORING, SCORING_LABELS, DEFAULT_LINEUP, COMMISH_MODES,
  ROSTER_SLOT_ORDER, SLOT_LABELS,
} from "../lib/constants.js";

// Private league builder. Deep customization of scoring, roster, and draft —
// but the draft board itself (player pool + ADP) is scenario-locked and can
// never be modified by a commissioner.
export default function CreateLeague() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [size, setSize] = useState(10);
  const [mode, setMode] = useState(COMMISH_MODES.PLAYING);
  const [teamName, setTeamName] = useState("");
  const [scoring, setScoring] = useState({ ...DEFAULT_SCORING });
  const [lineup, setLineup] = useState({ ...DEFAULT_LINEUP });
  const [pickClock, setPickClock] = useState(60);
  const [draftOrder, setDraftOrder] = useState("random");
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");

  async function create() {
    setErr("");
    try {
      // Look up whichever scenario is actually marked active right now —
      // there's no backend to resolve this later, so it has to happen here.
      const activeSnap = await getDocs(query(collection(db, "scenarios"), where("active", "==", true), limit(1)));
      if (activeSnap.empty) {
        setErr('No scenario is active yet. Ask an admin to open the Admin panel and click "Make active" on one first.');
        return;
      }
      const scenarioId = activeSnap.docs[0].id;
      const res = await createPrivateLeague(user, {
        name, size: Number(size), commissionerMode: mode, commissionerTeamName: teamName,
        scoring, lineup, pickClockMs: pickClock * 1000, draftOrder,
        scenarioId,
      });
      setResult(res);
    } catch (e) { setErr(e.message); }
  }

  if (result) return (
    <div className="page" style={{ maxWidth: 520 }}>
      <div className="card raised" style={{ textAlign: "center" }}>
        <h2>League created</h2>
        <p>Share this invite code with your league:</p>
        <div className="digits" style={{ fontSize: "2.4rem", color: "var(--amber)", letterSpacing: "0.2em" }}>{result.code}</div>
        <button onClick={() => nav(`/league/${result.id}`)} style={{ marginTop: "1rem" }}>Go to league</button>
      </div>
    </div>
  );

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <h1>Create a private league</h1>
      <div className="card">
        <h3>Basics</h3>
        <label>League name</label>
        <input value={name} onChange={e => setName(e.target.value)} placeholder="The Replay Bowl" />
        <div className="grid-2">
          <div><label>Teams</label>
            <select value={size} onChange={e => setSize(e.target.value)}>
              {[4, 6, 8, 10, 12, 14].map(n => <option key={n} value={n}>{n}</option>)}
            </select></div>
          <div><label>Your role</label>
            <select value={mode} onChange={e => setMode(e.target.value)}>
              <option value={COMMISH_MODES.PLAYING}>Commissioner who plays</option>
              <option value={COMMISH_MODES.SPECTATING}>Commissioner who spectates</option>
            </select></div>
        </div>
        {mode === COMMISH_MODES.PLAYING && <>
          <label>Your team name</label>
          <input value={teamName} onChange={e => setTeamName(e.target.value)} />
          <p className="muted">Playing commissioners cannot adjust player points. Spectating commissioners can — and every adjustment lands in the league's public audit log.</p>
        </>}
      </div>

      <div className="card">
        <h3>Roster slots</h3>
        <div className="grid-3">
          {ROSTER_SLOT_ORDER.map(slot => (
            <div key={slot}><label>{SLOT_LABELS[slot] || slot}</label>
              <input type="number" min="0" max="8" value={lineup[slot] ?? 0}
                onChange={e => setLineup(l => ({ ...l, [slot]: Number(e.target.value) }))} />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Scoring</h3>
        <p className="muted">Every value is yours to change — go full PPR, half-point, TD-only, whatever your league argues about.</p>
        <div className="grid-3">
          {Object.entries(scoring).map(([k, v]) => (
            <div key={k}><label>{SCORING_LABELS[k] || k}</label>
              <input type="number" step="0.05" value={v}
                onChange={e => setScoring(s => ({ ...s, [k]: Number(e.target.value) }))} />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Draft settings</h3>
        <div className="grid-2">
          <div><label>Pick clock (seconds)</label>
            <input type="number" min="15" max="600" value={pickClock} onChange={e => setPickClock(Number(e.target.value))} /></div>
          <div><label>Draft order</label>
            <select value={draftOrder} onChange={e => setDraftOrder(e.target.value)}>
              <option value="random">Randomized at draft time</option>
              <option value="manual">Set by commissioner</option>
            </select></div>
        </div>
        <p className="muted">The draft board — player pool, rankings, and ADP — comes from the active scenario and can't be edited by commissioners.</p>
      </div>

      {err && <p style={{ color: "var(--flag)" }}>{err}</p>}
      <button onClick={create} disabled={!name || !user}>Create league</button>
    </div>
  );
}
