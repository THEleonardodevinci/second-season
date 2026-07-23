import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function AuthPage() {
  const { signIn, signUp } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");

  async function go() {
    setErr("");
    try {
      if (mode === "in") await signIn(email, pw);
      else await signUp(email, pw, name);
      nav("/lobby");
    } catch (e) { setErr(e.message); }
  }

  return (
    <div className="page" style={{ maxWidth: 420 }}>
      <div className="card">
        <h2>{mode === "in" ? "Sign in" : "Create account"}</h2>
        {mode === "up" && <><label>Display name</label><input value={name} onChange={e => setName(e.target.value)} /></>}
        <label>Email</label><input value={email} onChange={e => setEmail(e.target.value)} type="email" />
        <label>Password</label><input value={pw} onChange={e => setPw(e.target.value)} type="password" />
        {err && <p style={{ color: "var(--flag)" }}>{err}</p>}
        <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={go}>{mode === "in" ? "Sign in" : "Create account"}</button>
          <button className="ghost" onClick={() => setMode(m => m === "in" ? "up" : "in")}>
            {mode === "in" ? "Need an account?" : "Have an account?"}
          </button>
        </div>
      </div>
    </div>
  );
}
