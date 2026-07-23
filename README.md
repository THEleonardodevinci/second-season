# Second Season

Fantasy football for Madden-simulated seasons. Every scenario replays a slice of football history — public leagues draft every 10 minutes, weekly scores land in a live 1-hour "wave," and admins run the world.

*(Working title. To rename: edit `src/config/branding.js` and the `<Link className="brand">` in `src/components/NavBar.jsx`.)*

## Quick start

1. `npm install`
2. Create a Firebase project (free Spark plan works) → enable **Email/Password auth** and **Firestore**.
3. Paste your web app config into `src/firebase.js` (and `scripts/seed.js`).
4. Deploy `firestore.rules` (Firebase console → Firestore → Rules, or `firebase deploy --only firestore:rules`).
5. `npm run seed` — creates the demo "2012 Replay" scenario with a 48-player pool.
6. `npm run dev`, create an account, then in the Firebase console set `users/<your-uid>.role = "admin"` to unlock the Admin panel.

## The three roles

| Role | Powers |
|---|---|
| **Player** | Join leagues, draft, set lineups, claim waivers, customize team name + avatar |
| **Commissioner** (private leagues only) | Custom scoring/rosters/draft settings, invite code, remove players. **Spectating** commissioners can adjust player points; **playing** commissioners cannot. Every action is written to a league-visible audit log. Commissioners can NEVER edit the draft board. |
| **Admin** | Create scenarios, upload player pools + ADP draft boards, input weekly Madden stats, start the score wave, advance weeks |

## Core mechanics (all implemented in `src/lib/`)

- **Public lobby** (`leagueService.js` + `PublicLobby.jsx`) — templates for beginner/pro 8- and 10-team leagues; 10-minute draft clock that self-extends +3 min while unfilled; per-slot bot vote buttons requiring ≥75% of joined humans; a replacement league should be opened when one fills (see *Finishing touches* below).
- **Snake draft** (`snakeDraft.js` + `DraftRoom.jsx`) — 1-minute board review, pick clock, transaction-safe picks, searchable/sortable board with ADP, position-colored **squares board**, all-team roster tab. Tapping any player anywhere opens the one shared `PlayerProfileModal` (name, picture, week-by-week stats).
- **Bots** (`bots.js`) — draft near-ADP with human noise (chalk 60%, slides 25%, reaches 15%), respect roster needs in later rounds, set lineups by projection with occasional gut calls. Bot picks resolve client-side after a human-feeling 4–12s delay.
- **Season** (`schedule.js`) — 3-real-day weeks, 14-game regular season with bye weeks (weeks 6 & 9 windows), standings with head-to-head tiebreaker then points-for, 8-team playoff bracket across weeks 15–17.
- **The score wave** (`wave.js`) — the signature. Admin starts it; a seeded PRNG precomputes 4–9 random point bursts per player across the hour. Every client renders identical "live" scores with zero extra writes, and totals land exactly on the true finals at T+60:00.
- **Waivers** — instant claims; undrafted players fall to the pool automatically (anyone not in `rosteredIds`).
- **Scoring** (`scoring.js`) — stat lines × per-league scoring settings. Private leagues can customize every value; the ESPN-PPR default lives in `constants.js`.

## Firestore data model

```
users/{uid}                     role, displayName, avatarUrl
scenarios/{sid}                 name, season, active
  players/{pid}                 name, pos, nflTeam, adp, imageUrl
  weeks/{week}                  stats: { [pid]: {passYd, rushTD, ...} }, complete
waves/{sid}_w{week}             startedAt, seed, plans, finals
leagues/{lid}                   type, size, status, scoring, lineup, draft state,
                                botVotes, inviteCode, commissionerUid/Mode,
                                schedule, results, currentWeek, waveWeek
  teams/{tid}                   ownerUid, teamName, avatarUrl, slot, isBot,
                                roster[], lineupSlots[], wins/losses
  picks/{id}                    pickNumber, playerId, teamDocId
  waiverClaims/{id}             teamDocId, added, dropped
  auditLog/{id}                 action, detail, byName  (public to league)
  adjustments/{id}              week, playerId, delta, reason (spectating commish only)
```

League status flow: `filling → reviewing (1 min) → drafting → inseason → playoffs → done`.

## Tuning bot behavior

`src/lib/constants.js` has two values that control how long a bot "thinks"
before making its draft pick:

```js
export const BOT_PICK_DELAY_MIN_MS = 4 * 1000;
export const BOT_PICK_DELAY_MAX_MS = 12 * 1000;
```

Each bot pick waits a random amount of time in that range — narrow the gap
for a more uniform pace, widen it for a more human, uneven feel, or drop both
way down (e.g. 500/1500) for fast test drafts.

## NFL schedule (real team matchups, not fantasy)

Separate from any fantasy "Versus" matchup, there's an **NFL Schedule** tab —
in the draft room (handy for checking a player's bye week before you pick)
and in the league page once the season's live. It shows the actual NFL
team-vs-team games for whichever week you select.

This needs data from an admin first: in the **Admin panel**, under a
scenario, paste the season's real schedule as JSON keyed by week —
`{"1": {"games": [{"home":"DAL","away":"NYG"}], "byes": []}, "2": {...}}` —
and click **Upload NFL schedule**. Until that's uploaded, the tab just says
so; nothing else breaks.

## Finding your way back to a league

Click **My Leagues** in the nav bar any time — it lists every league you have a
team in (public or private, any status) and links straight to the right page:
the waiting room / draft room while it's filling or drafting, the league hub
once the season's live.

*Setup note:* this uses a Firestore "collection group" query. The very first
time you load `/my-leagues`, if Firestore hasn't seen that query shape before,
the browser console will show an error with a direct link to auto-create the
required index — click it, wait ~a minute, reload. After that it just works.

## How public leagues actually start filling

Nothing pre-creates public leagues — the lobby bootstraps itself. The first
time anyone opens **Public Leagues**, it checks for an active scenario (set
one via **Make active** in the Admin panel) and tops each template up to its
target count. From there:

- The countdown you see is real: when it hits zero, if the league is full it
  moves into a 1-minute board-review window and then the live draft; if it's
  still short, the clock adds 3 minutes and keeps waiting.
- As soon as a league leaves the lobby (fills and starts), nothing refills its
  spot automatically yet — reopening the lobby page re-runs the top-up check
  and creates a replacement. If you want this to happen without anyone
  visiting the lobby, that's the one piece that still wants a small scheduled
  job (see below).

## Starting a private league / adding bots

1. **Create League** → fill out the form → you get a 6-character invite code.
2. Share the code; teammates use **Join by Code**.
3. While the league is filling, everyone (including the commissioner) lands
   in a waiting room: it shows who's joined, the invite code, and a **vote
   bot** button on every empty slot (needs ≥75% of joined humans, same as
   public leagues).
4. Whenever you're ready — full or not — the **commissioner** clicks **Start
   draft now**. That randomizes pick order, runs the 1-minute board review,
   then the live snake draft begins automatically.

## Roster slot order

`My Roster`, `Versus`, and the league-creation roster editor all now render
slots in a fixed order — QB, RB, RB, WR, WR, TE, FLEX, D/ST, K, then bench —
regardless of how the underlying settings object is stored. That order lives
in one place: `ROSTER_SLOT_ORDER` in `src/lib/constants.js`, alongside
`SLOT_LABELS` (so `DST` displays as "D/ST", etc.). Change either there if you
want a different order or labels.

## Finishing touches (wired for, not yet automated)

One piece still wants a scheduled hand — the cleanest path is a small
**Cloud Function** (needs Blaze plan) or a cron script you run every minute or
so, since a static site can't tick a clock on its own with nobody watching:

1. **Lobby replenisher without a visitor** — `ensurePublicLeaguesExist` runs
   client-side today (on lobby page load), which is enough as long as someone
   checks the lobby now and then. For a fully unattended lobby, call it on a
   timer instead.
2. **Pick-clock autopick** — if `pickDeadline` passes with nobody picking,
   nothing currently drafts for the stalled team. Reuse `botDraftPick` here.
3. **Schedule generation** — when a draft completes, call
   `buildSchedule(teamIds)` (already written in `schedule.js`) and save it to
   the league.
4. **Week finalization** — at wave end, write each matchup's final scores into
   `league.results` so standings accrue, and fold in commissioner
   `adjustments`.
5. **Playoff seeding** — after week 14, call `seedPlayoffs(computeStandings(...))`
   and `advanceBracket` after weeks 15 and 16.

Also on the list: profile-picture upload (Firebase Storage — `updateAvatar`
hook exists), a trade system, tightening `leagues` update rules to field-level
checks, and drag-and-drop lineup moves (tap-to-swap works today).

## Renaming candidates

Second Season · Alternate Sundays · Phantom Football · Wave League
