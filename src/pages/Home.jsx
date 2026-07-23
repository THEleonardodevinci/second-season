import { Link } from "react-router-dom";
import { BRAND } from "../config/branding.js";

export default function Home() {
  return (
    <div className="page">
      <div style={{ padding: "3rem 0 2rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "3.4rem", lineHeight: 1 }}>
          Second <span style={{ color: "var(--amber)" }}>Season</span>
        </h1>
        <p className="muted" style={{ fontSize: "1.05rem" }}>{BRAND.tagline}</p>
        <p style={{ maxWidth: 560, margin: "1rem auto" }}>
          Fantasy football for simulated seasons. Every scenario replays a slice of
          football history — draft your squad, set your lineup, and watch the scores
          roll in live during the weekly wave.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
          <Link to="/lobby"><button>Join a public league</button></Link>
          <Link to="/create"><button className="ghost">Create a private league</button></Link>
        </div>
      </div>
      <div className="grid-3">
        <div className="card"><h3>Drafts every 10 minutes</h3><p className="muted">Public leagues fill fast and draft on a rolling clock. Miss one, catch the next.</p></div>
        <div className="card"><h3>The score wave</h3><p className="muted">Weekly results don't just appear — points burst in over a live hour, like Sunday afternoon.</p></div>
        <div className="card"><h3>Full commissioner control</h3><p className="muted">Private leagues with custom scoring, rosters, and drafts — plus a public audit log for every commissioner action.</p></div>
      </div>
    </div>
  );
}
