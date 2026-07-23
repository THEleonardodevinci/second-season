import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { myLeagues } from "../lib/leagueService.js";

// The way back. Anywhere you can lose the URL to a league — clicking Home,
// closing the tab, coming back tomorrow — this page finds it again.
export default function MyLeagues() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    myLeagues(user.uid)
      .then(setRows)
      .catch(e => { setError(e?.message || String(e)); setRows([]); });
  }, [user]);

  if (!user) return <div className="page"><p className="muted">Sign in to see your leagues.</p></div>;

  if (error) return (
    <div className="page">
      <h1>My leagues</h1>
      <div className="card raised">
        <p style={{ color: "var(--flag)", margin: 0 }}>Couldn't load your leagues — this is almost always a one-time Firestore setup step, not a real "no leagues" state.</p>
        <p className="muted" style={{ wordBreak: "break-all", marginTop: "0.5rem" }}>{error}</p>
        <p className="muted" style={{ marginTop: "0.5rem" }}>
          This page uses a "collection group" query, which needs its own index the very first time it runs.
          If the text above includes a firebase.google.com link, open it, click <strong>Create Index</strong>,
          wait about a minute for it to finish building, then reload this page.
        </p>
      </div>
    </div>
  );

  if (rows === null) return <div className="page"><p className="muted">Loading your leagues…</p></div>;
  if (rows.length === 0) return (
    <div className="page">
      <h1>My leagues</h1>
      <p className="muted">You haven't joined any leagues yet. Try the public lobby or create a private one.</p>
    </div>
  );

  return (
    <div className="page">
      <h1>My leagues</h1>
      {rows.map(r => (
        <Link key={r.leagueId} to={statusRoute(r.league)} className="card"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ margin: 0 }}>{r.league.name || r.league.label}</h3>
            <span className="muted">{r.team.teamName}</span>
          </div>
          <span className="tag">{statusLabel(r.league.status)}</span>
        </Link>
      ))}
    </div>
  );
}

function statusRoute(league) {
  return ["filling", "reviewing", "drafting"].includes(league.status)
    ? `/draft/${league.id}` : `/league/${league.id}`;
}
function statusLabel(status) {
  return {
    filling: "Waiting to fill", reviewing: "Board review", drafting: "Drafting now",
    inseason: "In season", playoffs: "Playoffs", done: "Season complete",
  }[status] || status;
}
