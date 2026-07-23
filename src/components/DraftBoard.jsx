import { useMemo, useState } from "react";
import { POSITION_COLORS } from "../lib/constants.js";

// Searchable / sortable board of available players (with ADP).
// Tapping a row opens the shared PlayerProfileModal via onOpenPlayer.
export default function DraftBoard({ players, draftedIds = [], onOpenPlayer, onDraft, canDraft }) {
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState("ALL");
  const [sort, setSort] = useState("adp");
  const drafted = useMemo(() => new Set(draftedIds), [draftedIds]);

  const filtered = useMemo(() => {
    let list = players.filter(p => !drafted.has(p.id));
    if (pos !== "ALL") list = list.filter(p => p.pos === pos);
    if (search) list = list.filter(p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      (p.nflTeam || "").toLowerCase().includes(search.toLowerCase()));
    list.sort((a, b) => sort === "adp" ? (a.adp ?? 999) - (b.adp ?? 999)
      : sort === "name" ? a.name.localeCompare(b.name)
      : (a.pos || "").localeCompare(b.pos || ""));
    return list;
  }, [players, drafted, search, pos, sort]);

  return (
    <div>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
        <input placeholder="Search players or teams…" value={search}
          onChange={e => setSearch(e.target.value)} style={{ flex: 2, minWidth: 160 }} />
        <select value={pos} onChange={e => setPos(e.target.value)} style={{ flex: 1, minWidth: 90 }}>
          {["ALL", "QB", "RB", "WR", "TE", "K", "DST"].map(p => <option key={p}>{p}</option>)}
        </select>
        <select value={sort} onChange={e => setSort(e.target.value)} style={{ flex: 1, minWidth: 110 }}>
          <option value="adp">Sort: ADP</option>
          <option value="name">Sort: Name</option>
          <option value="pos">Sort: Position</option>
        </select>
      </div>
      <table>
        <thead><tr><th>Player</th><th>Pos</th><th>Team</th><th>ADP</th>{onDraft && <th />}</tr></thead>
        <tbody>
          {filtered.slice(0, 120).map(p => (
            <tr key={p.id} style={{ cursor: "pointer" }}>
              <td onClick={() => onOpenPlayer(p)}>{p.name}</td>
              <td><span className="pos-pill" style={{ background: POSITION_COLORS[p.pos] }}>{p.pos}</span></td>
              <td className="muted">{p.nflTeam}</td>
              <td className="digits">{p.adp ?? "—"}</td>
              {onDraft && <td><button disabled={!canDraft} onClick={() => onDraft(p)}>Draft</button></td>}
            </tr>
          ))}
        </tbody>
      </table>
      {filtered.length === 0 && <p className="muted">No players match. Clear the search to see the full board.</p>}
    </div>
  );
}
