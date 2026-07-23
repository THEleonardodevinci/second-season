import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Paste your Firebase project config here (Console > Project settings > Web app)
const firebaseConfig = {
  apiKey: "AIzaSyAxN69keNIPIw47iRjadS-9B5pC57N6luw",
  authDomain: "second-season-80d01.firebaseapp.com",
  projectId: "second-season-80d01",
  storageBucket: "second-season-80d01.firebasestorage.app",
  messagingSenderId: "115651683362",
  appId: "1:115651683362:web:f10e849bd68d4aec1ed67b",
  measurementId: "G-L0PJ64ZP84"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
