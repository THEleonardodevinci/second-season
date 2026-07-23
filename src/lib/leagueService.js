// All Firestore reads/writes live here so pages stay clean.
// Collections (see README for full data model):
//   users, scenarios, scenarios/{id}/players, leagues, leagues/{id}/teams,
//   leagues/{id}/picks, leagues/{id}/matchups, leagues/{id}/waiverClaims,
//   leagues/{id}/auditLog, waves

import {
  collection, collectionGroup, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, limit, runTransaction, serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase.js";
import {
  PUBLIC_DRAFT_INTERVAL_MS, PUBLIC_DRAFT_EXTENSION_MS, BOT_VOTE_THRESHOLD,
  DEFAULT_LINEUP, DEFAULT_SCORING, COMMISH_MODES, PUBLIC_TEMPLATES,
  DRAFT_REVIEW_MS, DEFAULT_PICK_CLOCK_MS,
} from "./constants.js";
import { teamForPick, roundsForLineup } from "./snakeDraft.js";
import { buildSchedule } from "./schedule.js";
import { randomBotName } from "./bots.js";

// ---------- Public lobby ----------

export async function createPublicLeague(template, scenarioId) {
  return addDoc(collection(db, "leagues"), {
    type: "public",
    template: template.key,
    label: template.label,
    size: template.size,
    skill: template.skill,
    scenarioId,
    status: "filling",                       // filling -> reviewing -> drafting -> inseason -> playoffs -> done
    draftAt: Date.now() + PUBLIC_DRAFT_INTERVAL_MS,
    lineup: DEFAULT_LINEUP,
    scoring: DEFAULT_SCORING,
    botVotes: {},                            // { slotIndex: [uid, uid, ...] }
    createdAt: serverTimestamp(),
  });
}

// Keeps the public lobby stocked: for each template, top it up to its
// `keepOpen` count. Called from the lobby on load. Best-effort — if two
// people load the empty lobby at the exact same moment you may briefly get
// one extra league of a given template, which is harmless (it'll just fill
// slower); it self-corrects because this only tops up, never removes.
export async function ensurePublicLeaguesExist(scenarioId) {
  if (!scenarioId) return;
  const snap = await getDocs(query(collection(db, "leagues"),
    where("type", "==", "public"), where("status", "in", ["filling", "reviewing"])));
  const existing = snap.docs.map(d => ({ id: d.id, ...d.data() }));

  // Sweep first: a league's countdown only advances while someone's browser
  // has it open (that's what actually calls advanceFillingLeague). If a
  // "filling" league's timer ran out with nobody watching, it just freezes
  // at 0:00 forever — and worse, it still counts toward "already have
  // enough of this template," silently blocking a fresh replacement from
  // ever spawning. Nudging every stale one forward here, on every lobby
  // load, means the lobby heals itself regardless of who's watching.
  await Promise.all(existing
    .filter(l => l.status === "filling" && Date.now() >= (l.draftAt || 0))
    .map(l => advanceFillingLeague(l.id)));

  for (const t of PUBLIC_TEMPLATES) {
    const have = existing.filter(l => l.template === t.key).length;
    for (let i = have; i < t.keepOpen; i++) {
      await createPublicLeague(t, scenarioId);
    }
  }
}

// Randomizes each team's draft slot (fair pick order) and moves the league
// into the 1-minute board-review window. Guarded so it only ever fires once,
// even if several clients call it around the same moment.
export async function beginReview(leagueId) {
  const leagueRef = doc(db, "leagues", leagueId);
  const teams = await getDocs(collection(db, "leagues", leagueId, "teams"));
  const ids = teams.docs.map(d => d.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(leagueRef);
    const L = snap.data();
    if (!L || L.status !== "filling") return;   // already advanced — no-op
    ids.forEach((id, slot) => tx.update(doc(db, "leagues", leagueId, "teams", id), { slot }));
    tx.update(leagueRef, { status: "reviewing", draftStartsAt: Date.now() + DRAFT_REVIEW_MS });
  });
}

// Call when a "filling" league's timer expires: extend 3 min if still short
// of players, or kick off board review if it's actually full.
export async function advanceFillingLeague(leagueId) {
  const leagueRef = doc(db, "leagues", leagueId);
  const [leagueSnap, teamsSnap] = await Promise.all([
    getDoc(leagueRef), getDocs(collection(db, "leagues", leagueId, "teams")),
  ]);
  const L = leagueSnap.data();
  if (!L || L.status !== "filling") return;
  if (teamsSnap.size >= L.size) { await beginReview(leagueId); return; }
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(leagueRef);
    const cur = snap.data();
    if (!cur || cur.status !== "filling" || Date.now() < cur.draftAt) return;
    tx.update(leagueRef, { draftAt: cur.draftAt + PUBLIC_DRAFT_EXTENSION_MS });
  });
}

// Commissioner-only manual override: start the board-review window right
// now, regardless of the timer or whether every slot is filled.
export async function commissionerStartDraft(leagueId) {
  await beginReview(leagueId);
}

// Flips a league from board-review into the live snake draft.
export async function beginDraftNow(leagueId) {
  const leagueRef = doc(db, "leagues", leagueId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(leagueRef);
    const L = snap.data();
    if (!L || L.status !== "reviewing") return;   // already started — no-op
    tx.update(leagueRef, {
      status: "drafting", currentPick: 0, draftedIds: [],
      pickDeadline: Date.now() + (L.draftSettings?.pickClockMs || DEFAULT_PICK_CLOCK_MS),
    });
  });
}

// Every league a person has a team in, newest first-ish, for the "My Leagues" page.
export async function myLeagues(uid) {
  const teamsSnap = await getDocs(query(collectionGroup(db, "teams"), where("ownerUid", "==", uid)));
  const out = [];
  for (const d of teamsSnap.docs) {
    const leagueId = d.ref.parent.parent.id;
    const leagueSnap = await getDoc(doc(db, "leagues", leagueId));
    if (leagueSnap.exists()) out.push({ leagueId, team: d.data(), league: { id: leagueId, ...leagueSnap.data() } });
  }
  return out;
}

export async function joinLeague(leagueId, user, teamName) {
  const teamsRef = collection(db, "leagues", leagueId, "teams");
  return runTransaction(db, async (tx) => {
    const leagueRef = doc(db, "leagues", leagueId);
    const league = (await tx.get(leagueRef)).data();
    const teams = await getDocs(teamsRef);
    if (teams.size >= league.size) throw new Error("League is full");
    if (teams.docs.some(d => d.data().ownerUid === user.uid)) throw new Error("Already joined");
    const slot = teams.size;
    tx.set(doc(teamsRef), {
      ownerUid: user.uid, ownerName: user.displayName || "Manager",
      teamName: teamName || `Team ${slot + 1}`, avatarUrl: user.photoURL || null,
      slot, isBot: false, roster: [], wins: 0, losses: 0, joinedAt: serverTimestamp(),
    });
  });
}

// Vote to fill an empty slot with a bot; adds the bot at >= 75% of joined humans
export async function voteForBot(leagueId, slotIndex, uid) {
  const leagueRef = doc(db, "leagues", leagueId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(leagueRef);
    const L = snap.data();
    const votes = { ...(L.botVotes || {}) };
    const list = new Set(votes[slotIndex] || []);
    list.has(uid) ? list.delete(uid) : list.add(uid);   // tap again to un-vote
    votes[slotIndex] = [...list];
    tx.update(leagueRef, { botVotes: votes });
  });
  // Post-vote check runs outside the tx (needs teams subcollection)
  const teams = await getDocs(collection(db, "leagues", leagueId, "teams"));
  const humans = teams.docs.filter(d => !d.data().isBot).length;
  const L = (await getDoc(leagueRef)).data();
  const yes = (L.botVotes?.[slotIndex] || []).length;
  if (humans > 0 && yes / humans >= BOT_VOTE_THRESHOLD) {
    const taken = teams.docs.map(d => d.data().teamName);
    await addDoc(collection(db, "leagues", leagueId, "teams"), {
      ownerUid: null, ownerName: "BOT", teamName: randomBotName(taken),
      slot: teams.size, isBot: true, roster: [], wins: 0, losses: 0,
      joinedAt: serverTimestamp(),
    });
    const votes = { ...(L.botVotes || {}) };
    delete votes[slotIndex];
    await updateDoc(leagueRef, { botVotes: votes });
  }
}

// ---------- Private leagues ----------

function makeInviteCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no confusable chars
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

export async function createPrivateLeague(user, settings) {
  const code = makeInviteCode();
  const ref = await addDoc(collection(db, "leagues"), {
    type: "private",
    name: settings.name,
    size: settings.size,
    scenarioId: settings.scenarioId,
    status: "filling",
    inviteCode: code,
    commissionerUid: user.uid,
    commissionerMode: settings.commissionerMode,     // "playing" | "spectating"
    lineup: settings.lineup || DEFAULT_LINEUP,
    scoring: settings.scoring || DEFAULT_SCORING,    // fully custom
    draftSettings: {
      scheduledAt: settings.draftAt || null,
      pickClockMs: settings.pickClockMs || 60000,
      order: settings.draftOrder || "random",        // random | manual
    },
    waiverMode: "instant",
    createdAt: serverTimestamp(),
  });
  if (settings.commissionerMode === COMMISH_MODES.PLAYING) {
    await joinLeague(ref.id, user, settings.commissionerTeamName);
  }
  await logAudit(ref.id, user, "league_created", `League "${settings.name}" created`);
  return { id: ref.id, code };
}

export async function joinByCode(code, user, teamName) {
  const q = query(collection(db, "leagues"), where("inviteCode", "==", code.toUpperCase()), limit(1));
  const res = await getDocs(q);
  if (res.empty) throw new Error("No league found for that code");
  await joinLeague(res.docs[0].id, user, teamName);
  return res.docs[0].id;
}

export async function removePlayer(leagueId, commissioner, teamDocId, teamName) {
  await deleteDoc(doc(db, "leagues", leagueId, "teams", teamDocId));
  await logAudit(leagueId, commissioner, "player_removed", `Removed team "${teamName}"`);
}

// Spectating commissioners only (enforced in rules + UI): score adjustment
export async function adjustPlayerPoints(leagueId, commissioner, week, playerId, delta, reason) {
  await addDoc(collection(db, "leagues", leagueId, "adjustments"), {
    week, playerId, delta, reason, byUid: commissioner.uid, at: serverTimestamp(),
  });
  await logAudit(leagueId, commissioner, "points_adjusted",
    `Week ${week}: ${delta > 0 ? "+" : ""}${delta} pts to player ${playerId} — ${reason || "no reason given"}`);
}

// ---------- Audit log (public to all league members) ----------
export async function logAudit(leagueId, user, action, detail) {
  return addDoc(collection(db, "leagues", leagueId, "auditLog"), {
    action, detail, byUid: user.uid, byName: user.displayName || "Commissioner",
    at: serverTimestamp(),
  });
}

// ---------- Draft ----------

export async function makePick(leagueId, teamDocId, player, pickNumber) {
  const leagueRef = doc(db, "leagues", leagueId);
  await runTransaction(db, async (tx) => {
    const L = (await tx.get(leagueRef)).data();
    if (L.status !== "drafting") throw new Error("Draft not live");
    if (L.currentPick !== pickNumber) throw new Error("Not this pick");
    const teams = await getDocs(collection(db, "leagues", leagueId, "teams"));
    const onClock = teamForPick(pickNumber, L.size);
    const team = teams.docs.find(d => d.data().slot === onClock);
    if (team.id !== teamDocId) throw new Error("Not your pick");
    if ((L.draftedIds || []).includes(player.id)) throw new Error("Player already drafted");
    tx.set(doc(collection(db, "leagues", leagueId, "picks")), {
      pickNumber, playerId: player.id, playerName: player.name, pos: player.pos,
      nflTeam: player.nflTeam, teamDocId, at: serverTimestamp(),
    });
    tx.update(doc(db, "leagues", leagueId, "teams", teamDocId), {
      roster: [...(team.data().roster || []), player.id],
    });
    const total = L.size * roundsForLineup(L.lineup);
    const next = pickNumber + 1;
    const draftJustFinished = next >= total;
    tx.update(leagueRef, {
      draftedIds: [...(L.draftedIds || []), player.id],
      currentPick: next,
      pickDeadline: Date.now() + (L.draftSettings?.pickClockMs || 60000),
      ...(draftJustFinished ? {
        status: "inseason", currentWeek: 1, results: [],
        // Build the season schedule right now — this is what "Versus" and
        // "Schedule" read from. Without this, every week looks like a bye
        // forever, since there'd be nothing to look a matchup up in.
        schedule: buildSchedule(teams.docs.slice()
          .sort((a, b) => a.data().slot - b.data().slot)
          .map(d => d.id)),
      } : {}),
    });
  });
}

// Safety net for any league that reached "inseason" before a schedule was
// ever generated (or somehow still has none) — builds one now. Called
// automatically from the league page on load; harmless to call repeatedly,
// since it no-ops once a schedule already exists.
export async function ensureLeagueSchedule(leagueId) {
  const leagueRef = doc(db, "leagues", leagueId);
  const leagueSnap = await getDoc(leagueRef);
  const L = leagueSnap.data();
  if (!L || (L.schedule && L.schedule.length > 0)) return;
  const teams = await getDocs(collection(db, "leagues", leagueId, "teams"));
  if (teams.empty) return;
  const teamIds = teams.docs.slice()
    .sort((a, b) => (a.data().slot ?? 0) - (b.data().slot ?? 0))
    .map(d => d.id);
  await updateDoc(leagueRef, {
    schedule: buildSchedule(teamIds),
    results: L.results || [],
  });
}

// ---------- Waivers: instant claims ----------
export async function claimWaiver(leagueId, teamDocId, addPlayer, dropPlayerId) {
  const leagueRef = doc(db, "leagues", leagueId);
  await runTransaction(db, async (tx) => {
    const L = (await tx.get(leagueRef)).data();
    if ((L.rosteredIds || L.draftedIds || []).includes(addPlayer.id))
      throw new Error("Player is already rostered");
    const teamRef = doc(db, "leagues", leagueId, "teams", teamDocId);
    const team = (await tx.get(teamRef)).data();
    let roster = [...(team.roster || [])];
    if (dropPlayerId) roster = roster.filter(id => id !== dropPlayerId);
    roster.push(addPlayer.id);
    tx.update(teamRef, { roster });
    const rostered = new Set(L.rosteredIds || L.draftedIds || []);
    rostered.add(addPlayer.id);
    if (dropPlayerId) rostered.delete(dropPlayerId);
    tx.update(leagueRef, { rosteredIds: [...rostered] });
  });
  await addDoc(collection(db, "leagues", leagueId, "waiverClaims"), {
    teamDocId, added: addPlayer.id, dropped: dropPlayerId || null, at: serverTimestamp(),
  });
}

// ---------- Live subscriptions ----------
export const watchLeague = (id, cb) => onSnapshot(doc(db, "leagues", id), s => cb({ id: s.id, ...s.data() }));
export const watchTeams = (id, cb) => onSnapshot(query(collection(db, "leagues", id, "teams"), orderBy("slot")), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))));
export const watchPicks = (id, cb) => onSnapshot(query(collection(db, "leagues", id, "picks"), orderBy("pickNumber")), s => cb(s.docs.map(d => d.data())));
export const watchAudit = (id, cb) => onSnapshot(query(collection(db, "leagues", id, "auditLog"), orderBy("at", "desc"), limit(100)), s => cb(s.docs.map(d => d.data())));
export const watchOpenPublicLeagues = (cb) => onSnapshot(query(collection(db, "leagues"), where("type", "==", "public"), where("status", "in", ["filling", "reviewing"])), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))));
