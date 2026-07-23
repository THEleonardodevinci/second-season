// Seed a demo "2012 Replay" scenario with a FULL player pool: 9 players per
// NFL team (QB, 2 RB, 3 WR, TE, K, DST) = 288 players total. That's enough
// for a full 14-team, 15-round draft (210 picks) with free agents left over
// for waivers, so a test draft won't run dry.
//
// Rosters are approximate 2012 depth charts for demo/testing purposes —
// replace with your own accurate pool anytime via the Admin panel's player
// uploader (paste JSON/CSV there, same as this script does under the hood).
//
// Run AFTER filling in src/firebase.js config:  npm run seed
// Then in Firebase console, set users/<your-uid>.role = "admin".

import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, doc, writeBatch } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAxN69keNIPIw47iRjadS-9B5pC57N6luw",
  authDomain: "second-season-80d01.firebaseapp.com",
  projectId: "second-season-80d01",
  storageBucket: "second-season-80d01.firebasestorage.app",
  messagingSenderId: "115651683362",
  appId: "1:115651683362:web:f10e849bd68d4aec1ed67b",
  measurementId: "G-L0PJ64ZP84"
};
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// team abbreviation -> { qb, rb: [RB1, RB2], wr: [WR1, WR2, WR3], te }
const TEAMS = {
  NE:  { qb: "Tom Brady", rb: ["Stevan Ridley", "Danny Woodhead"], wr: ["Wes Welker", "Brandon Lloyd", "Julian Edelman"], te: "Rob Gronkowski" },
  NYJ: { qb: "Mark Sanchez", rb: ["Shonn Greene", "Bilal Powell"], wr: ["Santonio Holmes", "Stephen Hill", "Jeremy Kerley"], te: "Jeff Cumberland" },
  BUF: { qb: "Ryan Fitzpatrick", rb: ["C.J. Spiller", "Fred Jackson"], wr: ["Stevie Johnson", "Donald Jones", "T.J. Graham"], te: "Scott Chandler" },
  MIA: { qb: "Ryan Tannehill", rb: ["Reggie Bush", "Daniel Thomas"], wr: ["Brian Hartline", "Davone Bess", "Marlon Moore"], te: "Anthony Fasano" },

  BAL: { qb: "Joe Flacco", rb: ["Ray Rice", "Bernard Pierce"], wr: ["Anquan Boldin", "Torrey Smith", "Jacoby Jones"], te: "Dennis Pitta" },
  PIT: { qb: "Ben Roethlisberger", rb: ["Rashard Mendenhall", "Jonathan Dwyer"], wr: ["Mike Wallace", "Antonio Brown", "Emmanuel Sanders"], te: "Heath Miller" },
  CIN: { qb: "Andy Dalton", rb: ["BenJarvus Green-Ellis", "Bernard Scott"], wr: ["A.J. Green", "Andrew Hawkins", "Marvin Jones"], te: "Jermaine Gresham" },
  CLE: { qb: "Brandon Weeden", rb: ["Trent Richardson", "Montario Hardesty"], wr: ["Josh Gordon", "Greg Little", "Mohamed Massaquoi"], te: "Benjamin Watson" },

  HOU: { qb: "Matt Schaub", rb: ["Arian Foster", "Ben Tate"], wr: ["Andre Johnson", "Kevin Walter", "DeVier Posey"], te: "Owen Daniels" },
  IND: { qb: "Andrew Luck", rb: ["Vick Ballard", "Donald Brown"], wr: ["Reggie Wayne", "T.Y. Hilton", "Donnie Avery"], te: "Coby Fleener" },
  JAX: { qb: "Blaine Gabbert", rb: ["Maurice Jones-Drew", "Rashad Jennings"], wr: ["Cecil Shorts", "Justin Blackmon", "Laurent Robinson"], te: "Marcedes Lewis" },
  TEN: { qb: "Jake Locker", rb: ["Chris Johnson", "Darius Reynaud"], wr: ["Kenny Britt", "Nate Washington", "Kendall Wright"], te: "Jared Cook" },

  DEN: { qb: "Peyton Manning", rb: ["Willis McGahee", "Ronnie Hillman"], wr: ["Demaryius Thomas", "Eric Decker", "Brandon Stokley"], te: "Jacob Tamme" },
  KC:  { qb: "Matt Cassel", rb: ["Jamaal Charles", "Peyton Hillis"], wr: ["Dwayne Bowe", "Jonathan Baldwin", "Dexter McCluster"], te: "Tony Moeaki" },
  OAK: { qb: "Carson Palmer", rb: ["Darren McFadden", "Mike Goodson"], wr: ["Denarius Moore", "Darrius Heyward-Bey", "Juron Criner"], te: "Brandon Myers" },
  SD:  { qb: "Philip Rivers", rb: ["Ryan Mathews", "Ronnie Brown"], wr: ["Malcom Floyd", "Robert Meachem", "Danario Alexander"], te: "Antonio Gates" },

  DAL: { qb: "Tony Romo", rb: ["DeMarco Murray", "Felix Jones"], wr: ["Dez Bryant", "Miles Austin", "Kevin Ogletree"], te: "Jason Witten" },
  NYG: { qb: "Eli Manning", rb: ["Ahmad Bradshaw", "David Wilson"], wr: ["Victor Cruz", "Hakeem Nicks", "Rueben Randle"], te: "Martellus Bennett" },
  PHI: { qb: "Michael Vick", rb: ["LeSean McCoy", "Bryce Brown"], wr: ["DeSean Jackson", "Jeremy Maclin", "Riley Cooper"], te: "Brent Celek" },
  WAS: { qb: "Robert Griffin III", rb: ["Alfred Morris", "Evan Royster"], wr: ["Pierre Garcon", "Santana Moss", "Josh Morgan"], te: "Fred Davis" },

  GB:  { qb: "Aaron Rodgers", rb: ["Alex Green", "James Starks"], wr: ["Greg Jennings", "Jordy Nelson", "Randall Cobb"], te: "Jermichael Finley" },
  CHI: { qb: "Jay Cutler", rb: ["Matt Forte", "Michael Bush"], wr: ["Brandon Marshall", "Alshon Jeffery", "Earl Bennett"], te: "Kellen Davis" },
  DET: { qb: "Matthew Stafford", rb: ["Mikel Leshoure", "Joique Bell"], wr: ["Calvin Johnson", "Nate Burleson", "Titus Young"], te: "Brandon Pettigrew" },
  MIN: { qb: "Christian Ponder", rb: ["Adrian Peterson", "Toby Gerhart"], wr: ["Percy Harvin", "Michael Jenkins", "Jerome Simpson"], te: "Kyle Rudolph" },

  ATL: { qb: "Matt Ryan", rb: ["Michael Turner", "Jacquizz Rodgers"], wr: ["Roddy White", "Julio Jones", "Harry Douglas"], te: "Tony Gonzalez" },
  CAR: { qb: "Cam Newton", rb: ["DeAngelo Williams", "Jonathan Stewart"], wr: ["Steve Smith", "Brandon LaFell", "David Gettis"], te: "Greg Olsen" },
  NO:  { qb: "Drew Brees", rb: ["Pierre Thomas", "Mark Ingram"], wr: ["Marques Colston", "Devery Henderson", "Lance Moore"], te: "Jimmy Graham" },
  TB:  { qb: "Josh Freeman", rb: ["Doug Martin", "LeGarrette Blount"], wr: ["Vincent Jackson", "Mike Williams", "Tiquan Underwood"], te: "Dallas Clark" },

  SF:  { qb: "Colin Kaepernick", rb: ["Frank Gore", "Kendall Hunter"], wr: ["Michael Crabtree", "Randy Moss", "Mario Manningham"], te: "Vernon Davis" },
  SEA: { qb: "Russell Wilson", rb: ["Marshawn Lynch", "Robert Turbin"], wr: ["Sidney Rice", "Golden Tate", "Doug Baldwin"], te: "Zach Miller" },
  STL: { qb: "Sam Bradford", rb: ["Steven Jackson", "Daryl Richardson"], wr: ["Danny Amendola", "Brandon Gibson", "Chris Givens"], te: "Lance Kendricks" },
  ARI: { qb: "John Skelton", rb: ["Beanie Wells", "LaRod Stephens-Howling"], wr: ["Larry Fitzgerald", "Andre Roberts", "Early Doucet"], te: "Rob Housler" },
};

const KICKERS = {
  NE: "Stephen Gostkowski", NYJ: "Nick Folk", BUF: "Rian Lindell", MIA: "Dan Carpenter",
  BAL: "Justin Tucker", PIT: "Shaun Suisham", CIN: "Mike Nugent", CLE: "Phil Dawson",
  HOU: "Shayne Graham", IND: "Adam Vinatieri", JAX: "Josh Scobee", TEN: "Rob Bironas",
  DEN: "Matt Prater", KC: "Ryan Succop", OAK: "Sebastian Janikowski", SD: "Nate Kaeding",
  DAL: "Dan Bailey", NYG: "Lawrence Tynes", PHI: "Alex Henery", WAS: "Kai Forbath",
  GB: "Mason Crosby", CHI: "Robbie Gould", DET: "Jason Hanson", MIN: "Blair Walsh",
  ATL: "Matt Bryant", CAR: "Graham Gano", NO: "Garrett Hartley", TB: "Connor Barth",
  SF: "David Akers", SEA: "Steven Hauschka", STL: "Greg Zuerlein", ARI: "Jay Feely",
};

const DST_NAMES = {
  NE: "Patriots", NYJ: "Jets", BUF: "Bills", MIA: "Dolphins",
  BAL: "Ravens", PIT: "Steelers", CIN: "Bengals", CLE: "Browns",
  HOU: "Texans", IND: "Colts", JAX: "Jaguars", TEN: "Titans",
  DEN: "Broncos", KC: "Chiefs", OAK: "Raiders", SD: "Chargers",
  DAL: "Cowboys", NYG: "Giants", PHI: "Eagles", WAS: "Redskins",
  GB: "Packers", CHI: "Bears", DET: "Lions", MIN: "Vikings",
  ATL: "Falcons", CAR: "Panthers", NO: "Saints", TB: "Buccaneers",
  SF: "49ers", SEA: "Seahawks", STL: "Rams", ARI: "Cardinals",
};

// A hand-picked "stud" tier — roughly 2012 preseason fantasy ADP order — so
// the top of the draft board still feels realistic. Everyone else (bench
// RB/WR/QB/TE, all kickers, all defenses) fills in behind them, kickers and
// defenses last, same as a real draft.
const STUD_ORDER = [
  "Adrian Peterson", "Arian Foster", "Ray Rice", "Calvin Johnson", "LeSean McCoy",
  "Aaron Rodgers", "Marshawn Lynch", "Doug Martin", "Drew Brees", "Brandon Marshall",
  "Tom Brady", "A.J. Green", "Alfred Morris", "Demaryius Thomas", "Jamaal Charles",
  "Peyton Manning", "Dez Bryant", "Julio Jones", "Rob Gronkowski", "Frank Gore",
  "Andre Johnson", "Jimmy Graham", "Matt Ryan", "Stevan Ridley", "Vincent Jackson",
  "Reggie Wayne", "Trent Richardson", "Cam Newton", "Roddy White", "C.J. Spiller",
  "Wes Welker", "Eric Decker", "Chris Johnson", "Victor Cruz", "Randall Cobb",
  "Tony Gonzalez", "Russell Wilson", "Steven Jackson", "Matt Forte", "Heath Miller",
  "DeMarco Murray", "Danny Amendola", "Marques Colston", "Torrey Smith", "Antonio Brown",
  "Michael Crabtree", "Percy Harvin", "Andrew Luck", "Hakeem Nicks", "Larry Fitzgerald",
];

function buildPlayerPool() {
  const pool = [];
  const seen = new Set();
  const add = (name, pos, team) => {
    const key = name + pos;
    if (seen.has(key)) return;         // guards against any accidental duplicate entry
    seen.add(key);
    pool.push({ name, pos, nflTeam: team });
  };

  for (const [team, r] of Object.entries(TEAMS)) {
    add(r.qb, "QB", team);
    r.rb.forEach(name => add(name, "RB", team));
    r.wr.forEach(name => add(name, "WR", team));
    add(r.te, "TE", team);
  }
  for (const [team, name] of Object.entries(KICKERS)) add(name, "K", team);
  for (const [team, city] of Object.entries(DST_NAMES)) add(`${city} D/ST`, "DST", team);

  // ADP: studs first (hand-picked order above), then every other skill
  // player in roster order, then all kickers, then all defenses.
  const studRank = new Map(STUD_ORDER.map((name, i) => [name, i]));
  const studs = pool.filter(p => studRank.has(p.name)).sort((a, b) => studRank.get(a.name) - studRank.get(b.name));
  const otherSkill = pool.filter(p => !studRank.has(p.name) && p.pos !== "K" && p.pos !== "DST");
  const kickers = pool.filter(p => p.pos === "K");
  const defenses = pool.filter(p => p.pos === "DST");

  return [...studs, ...otherSkill, ...kickers, ...defenses].map((p, i) => ({ ...p, adp: i + 1 }));
}

async function run() {
  const scen = await addDoc(collection(db, "scenarios"), {
    name: "2012 Replay", season: 2012, active: true,
    description: "The AP-2K-yards season, replayed from week 1.",
  });
  const players = buildPlayerPool();
  const batch = writeBatch(db);
  for (const p of players) {
    const ref = doc(collection(db, "scenarios", scen.id, "players"));
    batch.set(ref, { id: ref.id, ...p, imageUrl: null });
  }
  await batch.commit();
  console.log(`Seeded scenario ${scen.id} with ${players.length} players.`);
  console.log("That's enough for a full 14-team, 15-round draft (210 picks) with free agents left over for waivers.");
  console.log("Next: set your users/<uid>.role to 'admin' in the Firebase console.");
}
run();
