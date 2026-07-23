import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { collection, onSnapshot, query, orderBy, where, limit, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import CountdownTimer from "../components/CountdownTimer.jsx";
import {
  watchOpenPublicLeagues, joinLeague, voteForBot, advanceFillingLeague, ensurePublicLeaguesExist,
} from "../lib/leagueService.js";
import { BOT_VOTE_THRESHOLD, PUBLIC_TEMPLATES } from "../lib/constants.js";

// The master public list. Every open league shows its fill state, draft
// countdown, and bot-vote buttons for each empty slot.
export default function PublicLobby() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [leagues, setLeagues] = useState([]);
  const [scenarioMissing, setScenarioMissing] = useState(false);
  useEffect(() => watchOpenPublicLeagues(setLeagues), []);

  // Make sure the lobby actually has leagues to show. Nothing creates these
  // on its own — this runs once when the lobby loads and tops each template
  // up to its target count, using whichever scenario an admin has marked active.
  useEffect(() => {
    (async () => {
      const snap = await getDocs(query(collection(db, "scenarios"), where("active", "==", true), limit(1)));
      if (snap.empty) { setScenarioMissing(true); return; }
      await ensurePublicLeaguesExist(snap.docs[0].id);
    })();
  }, []);

  const grouped = PUBLIC_TEMPLATES.map(t => ({
    ...t, leagues: leagues.filter(l => l.template === t.key),
  }));

  return (
    <div className="page">
      <h1>Public leagues</h1>
      <p className="muted">Leagues draft every 10 minutes. If a league isn't full at kickoff, the clock extends 3 minutes at a time until it fills. New leagues open as soon as one drafts.</p>
      {scenarioMissing && (
        <div className="card raised">
          <p style={{ margin: 0 }}>No scenario is active yet, so there's nothing to draft from. Ask an admin to open the Admin panel and click <strong>Make active</strong> on a scenario.</p>
        </div>
      )}
      {grouped.map(g => (
        <section key={g.key}>
          <h2 style={{ marginTop: "1.5rem" }}>{g.label}</h2>
          {g.leagues.length === 0 && !scenarioMissing && <p className="muted">Opening a fresh league…</p>}
          {g.leagues.map(l => (
            <LeagueCard key={l.id} league={l} user={user}
              onEnter={() => nav(`/draft/${l.id}`)} />
          ))}
        </section>
      ))}
    </div>
  );
}

function LeagueCard({ league, user, onEnter }) {
  const [teams, setTeams] = useState([]);
  useEffect(() => onSnapshot(
    query(collection(db, "leagues", league.id, "teams"), orderBy("slot")),
    s => setTeams(s.docs.map(d => ({ id: d.id, ...d.data() })))
  ), [league.id]);

  const joined = teams.some(t => t.ownerUid === user?.uid);
  const humans = teams.filter(t => !t.isBot).length;
  const emptySlots = league.size - teams.length;

  return (
    <div className="card">
      <div className="chyron">
        <span className="tag">{teams.length}/{league.size} teams</span>
        <CountdownTimer target={league.draftAt} label="Draft in"
          onExpire={() => advanceFillingLeague(league.id)} />
        {joined
          ? <button style={{ marginLeft: "auto" }} onClick={onEnter}>Enter draft room</button>
          : <button style={{ marginLeft: "auto" }} disabled={!user || emptySlots === 0}
              onClick={() => joinLeague(league.id, user).then(onEnter)}>Join</button>}
      </div>
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
        {teams.map(t => (
          <span key={t.id} className="tag" style={t.isBot ? { color: "var(--amber)" } : {}}>
            {t.isBot ? "🤖 " : ""}{t.teamName}
          </span>
        ))}
        {Array.from({ length: emptySlots }, (_, i) => {
          const slotIdx = teams.length + i;
          const votes = (league.botVotes?.[slotIdx] || []).length;
          const voted = (league.botVotes?.[slotIdx] || []).includes(user?.uid);
          const needed = Math.ceil(humans * BOT_VOTE_THRESHOLD);
          return (
            <button key={slotIdx} className="ghost" disabled={!joined}
              title={`75% of joined managers (${needed}) must vote to add a bot`}
              onClick={() => voteForBot(league.id, slotIdx, user.uid)}>
              {voted ? "✓ " : ""}Empty · vote bot ({votes}/{needed || "—"})
            </button>
          );
        })}
      </div>
    </div>
  );
}
