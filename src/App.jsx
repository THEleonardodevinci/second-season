import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import NavBar from "./components/NavBar.jsx";
import Home from "./pages/Home.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import PublicLobby from "./pages/PublicLobby.jsx";
import CreateLeague from "./pages/CreateLeague.jsx";
import JoinPrivate from "./pages/JoinPrivate.jsx";
import MyLeagues from "./pages/MyLeagues.jsx";
import DraftRoom from "./pages/DraftRoom.jsx";
import LeagueHome from "./pages/LeagueHome.jsx";
import AdminPanel from "./pages/AdminPanel.jsx";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <NavBar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/lobby" element={<PublicLobby />} />
          <Route path="/create" element={<CreateLeague />} />
          <Route path="/join" element={<JoinPrivate />} />
          <Route path="/my-leagues" element={<MyLeagues />} />
          <Route path="/draft/:leagueId" element={<DraftRoom />} />
          <Route path="/league/:leagueId" element={<LeagueHome />} />
          <Route path="/admin" element={<AdminPanel />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
