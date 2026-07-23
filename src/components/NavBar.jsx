import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { BRAND } from "../config/branding.js";

export default function NavBar() {
  const { user, isAdmin, signOut } = useAuth();
  return (
    <nav className="nav">
      <Link to="/" className="brand">Second <span>Season</span></Link>
      <NavLink to="/lobby">Public Leagues</NavLink>
      <NavLink to="/create">Create League</NavLink>
      <NavLink to="/join">Join by Code</NavLink>
      {user && <NavLink to="/my-leagues">My Leagues</NavLink>}
      {isAdmin && <NavLink to="/admin" style={{ color: "var(--flag)" }}>Admin</NavLink>}
      <div style={{ marginLeft: "auto" }} className="muted">
        {user ? (
          <>
            {user.displayName} · <a onClick={signOut} style={{ cursor: "pointer" }}>Sign out</a>
          </>
        ) : (
          <NavLink to="/auth">Sign in</NavLink>
        )}
      </div>
    </nav>
  );
}
