import { createContext, useContext, useEffect, useState } from "react";
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updateProfile,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);   // users/{uid}: role, avatarUrl, etc.
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u);
    if (u) {
      const snap = await getDoc(doc(db, "users", u.uid));
      if (snap.exists()) setProfile(snap.data());
      else {
        const fresh = { role: "player", displayName: u.displayName || "Manager", avatarUrl: null };
        await setDoc(doc(db, "users", u.uid), fresh);
        setProfile(fresh);
      }
    } else setProfile(null);
    setLoading(false);
  }), []);

  const value = {
    user, profile, loading,
    isAdmin: profile?.role === "admin",
    signIn: (e, p) => signInWithEmailAndPassword(auth, e, p),
    signUp: async (e, p, name) => {
      const cred = await createUserWithEmailAndPassword(auth, e, p);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, "users", cred.user.uid), { role: "player", displayName: name, avatarUrl: null });
    },
    signOut: () => signOut(auth),
    updateAvatar: async (url) => {
      await setDoc(doc(db, "users", user.uid), { avatarUrl: url }, { merge: true });
      setProfile(p => ({ ...p, avatarUrl: url }));
    },
  };
  return <Ctx.Provider value={value}>{loading ? null : children}</Ctx.Provider>;
}
