import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { joinByCode } from "../lib/leagueService.js";

export default function JoinPrivate() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="page" style={{ maxWidth: 420 }}>
      <div className="card">
        <h2>Join by invite code</h2>
        <label>Invite code</label>
        <input value={code} onChange={e => setCode(e.target.value.toUpperCase())} maxLength={6}
          className="digits" style={{ letterSpacing: "0.2em", fontSize: "1.2rem" }} />
        <label>Team name</label>
        <input value={teamName} onChange={e => setTeamName(e.target.value)} />
        {err && <p style={{ color: "var(--flag)" }}>{err}</p>}
        <button style={{ marginTop: "1rem" }} disabled={!user || code.length < 6}
          onClick={() => joinByCode(code, user, teamName)
            .then(id => nav(`/league/${id}`)).catch(e => setErr(e.message))}>
          Join league
        </button>
      </div>
    </div>
  );
}
