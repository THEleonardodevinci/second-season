// Admin-only operations. Admin status = users/{uid}.role === "admin"
// (set manually in the Firebase console, or via scripts/seed.js).

import {
  collection, doc, setDoc, addDoc, getDocs, updateDoc, deleteDoc, writeBatch, query, where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase.js";
import { buildBurstPlan } from "./wave.js";

// Scenarios: a named player universe + stat set ("2012 Replay", etc.)
export async function createScenario(name, description, season) {
  return addDoc(collection(db, "scenarios"), {
    name, description, season, active: false, createdAt: serverTimestamp(),
  });
}
export async function setActiveScenario(scenarioId) {
  const all = await getDocs(collection(db, "scenarios"));
  const batch = writeBatch(db);
  all.forEach(d => batch.update(d.ref, { active: d.id === scenarioId }));
  await batch.commit();
}

// Turns a scenario off without making anything else active — useful for
// clearing out scenarios that got stuck marked active (e.g. several at once).
export async function deactivateScenario(scenarioId) {
  await updateDoc(doc(db, "scenarios", scenarioId), { active: false });
}

// Permanently deletes a scenario: its player pool, weekly stats, and NFL
// schedule, then the scenario doc itself. Firestore doesn't cascade-delete
// subcollections automatically, so each one is cleared out first, in chunks
// (a batch tops out at 500 writes). Leagues already created against this
// scenario are left as-is — they keep their own copy of scoring/lineup —
// but their scenarioId will point at nothing, so only delete scenarios
// nothing is actively using.
export async function deleteScenario(scenarioId) {
  await deleteAllInCollection(collection(db, "scenarios", scenarioId, "players"));
  await deleteAllInCollection(collection(db, "scenarios", scenarioId, "weeks"));
  await deleteAllInCollection(collection(db, "scenarios", scenarioId, "nflSchedule"));
  await deleteDoc(doc(db, "scenarios", scenarioId));
}

async function deleteAllInCollection(colRef) {
  const snap = await getDocs(colRef);
  const docs = snap.docs;
  const CHUNK = 400;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = writeBatch(db);
    docs.slice(i, i + CHUNK).forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
}

// ---------- League cleanup ----------
// A league's scenarioId is set once, when it's created, and never changes —
// so a league made before the right scenario was active stays pointing at
// the wrong (or missing) one forever, even after you fix which scenario is
// active. The fix is to delete the stray league so a fresh one takes its
// place, not to change which scenario is active.

export async function listLeagues() {
  const snap = await getDocs(collection(db, "leagues"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function deleteLeague(leagueId) {
  await deleteAllInCollection(collection(db, "leagues", leagueId, "teams"));
  await deleteAllInCollection(collection(db, "leagues", leagueId, "picks"));
  await deleteAllInCollection(collection(db, "leagues", leagueId, "waiverClaims"));
  await deleteAllInCollection(collection(db, "leagues", leagueId, "auditLog"));
  await deleteAllInCollection(collection(db, "leagues", leagueId, "adjustments"));
  await deleteDoc(doc(db, "leagues", leagueId));
}

// Player pool upload: array of { id?, name, pos, nflTeam, adp, imageUrl }
export async function uploadPlayers(scenarioId, players) {
  const batch = writeBatch(db);
  players.forEach(p => {
    const ref = p.id
      ? doc(db, "scenarios", scenarioId, "players", p.id)
      : doc(collection(db, "scenarios", scenarioId, "players"));
    batch.set(ref, { ...p, id: ref.id }, { merge: true });
  });
  await batch.commit();
}

// Weekly stat input: stats = { [playerId]: { passYd: 312, passTD: 3, ... } }
// Pasted as JSON or CSV in the admin panel after the Madden sim.
export async function inputWeekStats(scenarioId, week, stats) {
  await setDoc(doc(db, "scenarios", scenarioId, "weeks", String(week)), {
    stats, complete: true, enteredAt: serverTimestamp(),
  });
}

// Same data, entered one player at a time from the quick-entry form. Uses a
// merge so saving one player never wipes out anyone else already entered
// for that week — { merge: true } recursively merges nested map fields, so
// this only ever touches stats.<playerId>, not the rest of the stats map.
export async function saveWeekPlayerStat(scenarioId, week, playerId, statLine) {
  await setDoc(doc(db, "scenarios", scenarioId, "weeks", String(week)), {
    stats: { [playerId]: statLine }, updatedAt: serverTimestamp(),
  }, { merge: true });
}

// Start the 1-hour wave for a week. Precomputes deterministic burst plans so
// every client renders identical live scores with no further writes.
export async function startWave(scenarioId, week, finalScoresByPlayer) {
  const waveSeed = `${scenarioId}-w${week}-${Date.now()}`;
  const plans = {};
  for (const [pid, score] of Object.entries(finalScoresByPlayer)) {
    plans[pid] = buildBurstPlan(pid, score, waveSeed);
  }
  await setDoc(doc(db, "waves", `${scenarioId}_w${week}`), {
    scenarioId, week, startedAt: Date.now(), seed: waveSeed, plans,
    finals: finalScoresByPlayer,
  });
  // Flip all in-season leagues on this scenario into "wave live" for the week
  const leagues = await getDocs(query(collection(db, "leagues"),
    where("scenarioId", "==", scenarioId), where("status", "==", "inseason")));
  const batch = writeBatch(db);
  leagues.forEach(l => batch.update(l.ref, { waveWeek: week }));
  await batch.commit();
}

// The real NFL schedule for a scenario's season — separate from any
// fantasy matchup. Upload all weeks at once as an object keyed by week:
// { "1": { games: [{home:"DAL",away:"NYG"}, ...], byes: [] }, "2": {...} }
export async function uploadNflSchedule(scenarioId, scheduleByWeek) {
  const batch = writeBatch(db);
  for (const [week, data] of Object.entries(scheduleByWeek)) {
    const ref = doc(db, "scenarios", scenarioId, "nflSchedule", String(week));
    batch.set(ref, { games: data.games || [], byes: data.byes || [] }, { merge: true });
  }
  await batch.commit();
}

export async function advanceWeek(scenarioId) {
  const leagues = await getDocs(query(collection(db, "leagues"),
    where("scenarioId", "==", scenarioId), where("status", "in", ["inseason", "playoffs"])));
  const batch = writeBatch(db);
  leagues.forEach(l => {
    const cur = l.data().currentWeek || 1;
    const next = cur + 1;
    batch.update(l.ref, {
      currentWeek: next,
      status: next >= 15 ? "playoffs" : l.data().status,
    });
  });
  await batch.commit();
}
