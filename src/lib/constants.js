// ---------- Core timing rules ----------
export const WEEK_LENGTH_DAYS = 3;            // one fantasy "week" = 3 real days
export const REGULAR_SEASON_WEEKS = 14;
export const PLAYOFF_WEEKS = [15, 16, 17];    // QF, SF, Championship
export const PLAYOFF_TEAMS = 8;
export const WAVE_DURATION_MS = 60 * 60 * 1000;   // 1-hour score wave

// ---------- Public lobby rules ----------
export const PUBLIC_DRAFT_INTERVAL_MS = 10 * 60 * 1000;  // drafts fire every 10 min
export const PUBLIC_DRAFT_EXTENSION_MS = 3 * 60 * 1000;  // +3 min while not full
export const BOT_VOTE_THRESHOLD = 0.75;                  // 75% of joined humans
export const DRAFT_REVIEW_MS = 60 * 1000;                // 1 min board review before pick 1
export const DEFAULT_PICK_CLOCK_MS = 60 * 1000;

// How long a bot "thinks" before making its draft pick — randomized between
// these two so it doesn't feel mechanical. Shorten both for faster test
// drafts, or widen the gap for a more human, uneven feel.
export const BOT_PICK_DELAY_MIN_MS = 4 * 1000;
export const BOT_PICK_DELAY_MAX_MS = 12 * 1000;

// Public league templates — the lobby always keeps at least `keepOpen` open of each
export const PUBLIC_TEMPLATES = [
  { key: "beg8",  label: "Beginner 8-Team",  size: 8,  skill: "beginner", keepOpen: 2 },
  { key: "pro8",  label: "Pro 8-Team",       size: 8,  skill: "pro",      keepOpen: 2 },
  { key: "beg10", label: "Beginner 10-Team", size: 10, skill: "beginner", keepOpen: 2 },
  { key: "pro10", label: "Pro 10-Team",      size: 10, skill: "pro",      keepOpen: 2 },
];

// ---------- Positions & roster ----------
// Canonical display order for roster/lineup slots — always render in this
// order, regardless of object key order, so "My Roster" reads QB, RB, RB,
// WR, WR, TE, FLEX, D/ST, K, then bench.
export const ROSTER_SLOT_ORDER = ["QB", "RB", "WR", "TE", "FLEX", "DST", "K", "BE"];
export const SLOT_LABELS = { QB: "QB", RB: "RB", WR: "WR", TE: "TE", FLEX: "FLEX", DST: "D/ST", K: "K", BE: "BENCH" };
export const POSITIONS = ["QB", "RB", "WR", "TE", "FLEX", "DST", "K", "BE"];
export const POSITION_COLORS = {   // squares-board background colors (ESPN-style)
  QB: "#E4544B", RB: "#3BA98F", WR: "#4D7CFE", TE: "#E8923B",
  K: "#9A6BD0", DST: "#8A6A4F", FLEX: "#5AA9C9", BE: "#5A6474",
};
export const DEFAULT_LINEUP = { QB: 1, RB: 2, WR: 2, TE: 1, FLEX: 1, DST: 1, K: 1, BE: 6 };

// ---------- Default scoring (ESPN PPR-style, fully overridable in private leagues) ----------
export const DEFAULT_SCORING = {
  passYd: 0.04, passTD: 4, passInt: -2,
  rushYd: 0.1, rushTD: 6,
  rec: 1, recYd: 0.1, recTD: 6,
  fumble: -2, twoPt: 2,
  fgMade: 3, fg50Plus: 5, xpMade: 1,
  dstSack: 1, dstInt: 2, dstFumRec: 2, dstTD: 6, dstShutout: 10,
};
export const SCORING_LABELS = {
  passYd: "Points per passing yard", passTD: "Passing TD", passInt: "Interception thrown",
  rushYd: "Points per rushing yard", rushTD: "Rushing TD",
  rec: "Reception (PPR)", recYd: "Points per receiving yard", recTD: "Receiving TD",
  fumble: "Fumble lost", twoPt: "Two-point conversion",
  fgMade: "Field goal", fg50Plus: "50+ yard FG", xpMade: "Extra point",
  dstSack: "D/ST sack", dstInt: "D/ST interception", dstFumRec: "D/ST fumble recovery",
  dstTD: "D/ST touchdown", dstShutout: "D/ST shutout",
};

// Labels for entering a player's actual stat line (a count of what they did
// this week) — different from SCORING_LABELS above, which describes the
// point-value RATE a league assigns to each stat, not the stat itself.
export const STAT_LABELS = {
  passYd: "Passing yards", passTD: "Passing TDs", passInt: "Interceptions thrown",
  rushYd: "Rushing yards", rushTD: "Rushing TDs",
  rec: "Receptions", recYd: "Receiving yards", recTD: "Receiving TDs",
  fumble: "Fumbles lost", twoPt: "2-point conversions",
  fgMade: "Field goals made", fg50Plus: "50+ yard field goals made", xpMade: "Extra points made",
  dstSack: "Sacks", dstInt: "Interceptions", dstFumRec: "Fumble recoveries",
  dstTD: "Defensive/ST touchdowns", dstShutout: "Shutouts (1 if held opponent to 0)",
};

// Abbreviation -> full name, for display only. Covers current team names
// plus a few historical ones (relocated franchises) since scenarios can
// replay any past season. Anything not listed just displays as-is.
export const NFL_TEAMS = {
  ARI: "Arizona Cardinals", ATL: "Atlanta Falcons", BAL: "Baltimore Ravens", BUF: "Buffalo Bills",
  CAR: "Carolina Panthers", CHI: "Chicago Bears", CIN: "Cincinnati Bengals", CLE: "Cleveland Browns",
  DAL: "Dallas Cowboys", DEN: "Denver Broncos", DET: "Detroit Lions", GB: "Green Bay Packers",
  HOU: "Houston Texans", IND: "Indianapolis Colts", JAX: "Jacksonville Jaguars", KC: "Kansas City Chiefs",
  LV: "Las Vegas Raiders", OAK: "Oakland Raiders", LAC: "Los Angeles Chargers", SD: "San Diego Chargers",
  LAR: "Los Angeles Rams", STL: "St. Louis Rams", MIA: "Miami Dolphins", MIN: "Minnesota Vikings",
  NE: "New England Patriots", NO: "New Orleans Saints", NYG: "New York Giants", NYJ: "New York Jets",
  PHI: "Philadelphia Eagles", PIT: "Pittsburgh Steelers", SF: "San Francisco 49ers", SEA: "Seattle Seahawks",
  TB: "Tampa Bay Buccaneers", TEN: "Tennessee Titans", WAS: "Washington Commanders",
};

export const ROLES = { PLAYER: "player", COMMISSIONER: "commissioner", ADMIN: "admin" };
export const COMMISH_MODES = { PLAYING: "playing", SPECTATING: "spectating" };

// Which stat fields make sense to show for each position in the admin's
// quick stat-entry form — no point showing passing yards for a kicker.
export const POSITION_STAT_FIELDS = {
  QB: ["passYd", "passTD", "passInt", "rushYd", "rushTD", "fumble", "twoPt"],
  RB: ["rushYd", "rushTD", "rec", "recYd", "recTD", "fumble", "twoPt"],
  WR: ["rec", "recYd", "recTD", "rushYd", "rushTD", "fumble", "twoPt"],
  TE: ["rec", "recYd", "recTD", "fumble", "twoPt"],
  K: ["fgMade", "fg50Plus", "xpMade"],
  DST: ["dstSack", "dstInt", "dstFumRec", "dstTD", "dstShutout"],
};
