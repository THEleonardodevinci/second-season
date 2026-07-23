import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import {
  watchLeague, watchTeams, watchPicks, makePick, voteForBot,
  advanceFillingLeague, commissionerStartDraft, beginDraftNow,
} from "../lib/leagueService.js";
import { teamForPick, roundAndPick, roundsForLineup } from "../lib/snakeDraft.js";
import { botDraftPick } from "../lib/bots.js";
import CountdownTimer from "../components/CountdownTimer.jsx";
import DraftBoard from "../components/DraftBoard.jsx";
import SquaresBoard from "../components/SquaresBoard.jsx";
import PlayerProfileModal from "../components/PlayerProfileModal.jsx";
import NflScheduleView from "../components/NflScheduleView.jsx";
import { POSITION_COLORS, BOT_VOTE_THRESHOLD, BOT_PICK_DELAY_MIN_MS, BOT_PICK_DELAY_MAX_MS } from "../lib/constants.js";

// Draft room: 1-minute review window, then live snake draft.
// Tabs: Draft (board) · Rosters (all teams) · Squares (the wall).
export default function DraftRoom() {
  const { leagueId } = useParams();
  const { user } = useAuth();
  const [league, setLeague] = useState(null);
  const [teams, setTeams] = useState([]);
  const [picks, setPicks] = useState([]);
  const [players, setPlayers] = useState([]);
  const [tab, setTab] = useState("draft");
  const [openPlayer, setOpenPlayer] = useState(null);

  useEffect(() => watchLeague(leagueId, setLeague), [leagueId]);
  useEffect(() => watchTeams(leagueId, setTeams), [leagueId]);
  useEffect(() => watchPicks(leagueId, setPicks), [leagueId]);
  useEffect(() => {
    if (!league?.scenarioId) return;
    getDocs(collection(db, "scenarios", league.scenarioId, "players"))
      .then(s => setPlayers(s.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, [league?.scenarioId]);

  const playersById = useMemo(() => Object.fromEntries(players.map(p => [p.id, p])), [players]);

  // Everything below must be computed with league?.-safe fallbacks and every
  // hook must run before any early return — React requires the exact same
  // hooks, in the exact same order, on every render of this component. If a
  // hook were declared after a conditional `return`, it would simply not run
  // on the render where league is still null, and React throws the moment a
  // later render calls it — crashing the whole app with no error boundary to
  // catch it (that's the "blank screen" this file used to produce).
  const rounds = roundsForLineup(league?.lineup || {});
  const myTeam = teams.find(t => t.ownerUid === user?.uid);
  const onClockSlot = league?.status === "drafting" ? teamForPick(league.currentPick || 0, league.size) : null;
  const onClockTeam = teams.find(t => t.slot === onClockSlot);
  const myTurn = league?.status === "drafting" && onClockTeam?.id === myTeam?.id;
  const { round, pickInRound } = roundAndPick(league?.currentPick || 0, league?.size || 1);
  const isCommish = league?.commissionerUid === user?.uid;

  // If a bot is on the clock, any connected client resolves its pick after a
  // short human-feeling delay (transaction in makePick keeps it race-safe).
  useEffect(() => {
    if (league?.status !== "drafting" || !onClockTeam?.isBot || !players.length) return;
    const delay = BOT_PICK_DELAY_MIN_MS + Math.random() * (BOT_PICK_DELAY_MAX_MS - BOT_PICK_DELAY_MIN_MS);
    const t = setTimeout(() => {
      const available = players.filter(p => !(league.draftedIds || []).includes(p.id));
      const roster = (onClockTeam.roster || []).map(id => playersById[id]).filter(Boolean);
      const choice = botDraftPick(available, roster, round, rounds, league.lineup);
      if (choice) makePick(league.id, onClockTeam.id, choice, league.currentPick).catch(() => {});
    }, delay);
    return () => clearTimeout(t);
  }, [league?.currentPick, league?.status, onClockTeam?.id, players.length]); // eslint-disable-line

  if (!league) return <div className="page"><p className="muted">Loading draft…</p></div>;

  if (league.status === "filling") {
    return (
      <div className="page">
        <h1>{league.label || league.name} · Waiting room</h1>
        <FillingRoom league={league} teams={teams} user={user} isCommish={isCommish} />
      </div>
    );
  }

  return (
    <div className="page">
      <h1>{league.label || league.name} · Draft</h1>

      {league.status === "reviewing" && (
        <div className="chyron">
          <span>Board review — draft begins in</span>
          <CountdownTimer target={league.draftStartsAt} onExpire={() => beginDraftNow(league.id)} />
          <span className="muted">Scout the board, check ADPs, plan your first pick.</span>
        </div>
      )}
      {league.status === "drafting" && (
        <div className="chyron">
          <span className="digits">R{round} · P{pickInRound}</span>
          <span>{myTurn ? "YOU'RE ON THE CLOCK" : `${onClockTeam?.teamName || "…"} is on the clock`}</span>
          <CountdownTimer target={league.pickDeadline} />
        </div>
      )}
      {league.status === "inseason" && (
        <div className="chyron"><span>Draft complete — your league page is live.</span>
          <a href={`/league/${league.id}`} style={{ marginLeft: "auto" }}>Go to league →</a></div>
      )}

      <div className="tabs">
        {["draft", "rosters", "squares", "nfl"].map(t => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {t === "draft" ? "Draft board" : t === "rosters" ? "Rosters" : t === "squares" ? "Squares" : "NFL Schedule"}
          </button>
        ))}
      </div>

      {tab === "draft" && (
        <DraftBoard players={players} draftedIds={league.draftedIds || []}
          onOpenPlayer={setOpenPlayer} canDraft={myTurn}
          onDraft={p => makePick(league.id, myTeam.id, p, league.currentPick).catch(e => alert(e.message))} />
      )}

      {tab === "rosters" && (
        <div className="grid-2">
          {teams.map(t => (
            <div key={t.id} className={"card" + (t.id === myTeam?.id ? " raised" : "")}>
              <h3>{t.isBot ? "🤖 " : ""}{t.teamName}</h3>
              {(t.roster || []).length === 0 && <p className="muted">No picks yet</p>}
              {(t.roster || []).map(pid => {
                const p = playersById[pid];
                return p ? (
                  <div key={pid} style={{ cursor: "pointer", padding: "0.2rem 0" }} onClick={() => setOpenPlayer(p)}>
                    <span className="pos-pill" style={{ background: POSITION_COLORS[p.pos] }}>{p.pos}</span>{" "}
                    {p.name} <span className="muted">{p.nflTeam}</span>
                  </div>
                ) : null;
              })}
            </div>
          ))}
        </div>
      )}

      {tab === "squares" && (
        <SquaresBoard teams={teams} picks={picks} rounds={rounds}
          playersById={playersById} onOpenPlayer={setOpenPlayer} />
      )}

      {tab === "nfl" && <NflScheduleView scenarioId={league.scenarioId} />}

      <PlayerProfileModal player={openPlayer} scoring={league.scoring}
        weekStats={openPlayer?.weekStats || {}} onClose={() => setOpenPlayer(null)} />
    </div>
  );
}

// Shown while a league is still filling: who's joined, an invite code for
// private leagues, bot-vote buttons for empty slots, and — for the
// commissioner of a private league — a button to start the draft whenever
// they're ready, full or not.
function FillingRoom({ league, teams, user, isCommish }) {
  const humans = teams.filter(t => !t.isBot).length;
  const emptySlots = league.size - teams.length;

  // Safety net: if this page is opened after the public draft timer already
  // expired (e.g. someone had the tab open), nudge the transition along.
  useEffect(() => {
    if (league.type === "public" && Date.now() >= league.draftAt) {
      advanceFillingLeague(league.id);
    }
  }, [league.id, league.type, league.draftAt]);

  return (
    <div className="card">
      {league.type === "private" && (
        <div className="chyron">
          <span>Invite code</span>
          <span className="digits" style={{ color: "var(--amber)", fontSize: "1.4rem", letterSpacing: "0.15em" }}>
            {league.inviteCode}
          </span>
          <span className="muted">Share this — anyone can join from "Join by Code."</span>
        </div>
      )}
      {league.type === "public" && (
        <div className="chyron">
          <span>Draft in</span>
          <CountdownTimer target={league.draftAt} onExpire={() => advanceFillingLeague(league.id)} />
        </div>
      )}

      <h3>{teams.length}/{league.size} teams joined</h3>
      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        {teams.map(t => (
          <span key={t.id} className="tag" style={t.isBot ? { color: "var(--amber)" } : {}}>
            {t.isBot ? "🤖 " : ""}{t.teamName}
          </span>
        ))}
        {Array.from({ length: emptySlots }, (_, i) => {
          const slotIdx = teams.length + i;
          const votes = (league.botVotes?.[slotIdx] || []).length;
          const voted = (league.botVotes?.[slotIdx] || []).includes(user?.uid);
          const needed = Math.ceil(humans * BOT_VOTE_THRESHOLD) || 1;
          return (
            <button key={slotIdx} className="ghost" disabled={!user}
              onClick={() => voteForBot(league.id, slotIdx, user.uid)}>
              {voted ? "✓ " : ""}Empty · vote bot ({votes}/{needed})
            </button>
          );
        })}
      </div>

      {league.type === "private" && isCommish && (
        <button onClick={() => commissionerStartDraft(league.id)}>
          {emptySlots > 0 ? `Start draft now (${emptySlots} slot${emptySlots > 1 ? "s" : ""} still open)` : "Start draft now"}
        </button>
      )}
      {league.type === "private" && !isCommish && (
        <p className="muted">Waiting for the commissioner to start the draft. Vote to fill open slots with bots in the meantime.</p>
      )}
    </div>
  );
}
