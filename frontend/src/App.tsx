// src/App.tsx
// Screen state machine: login → lobby → game → lobby
// Leaderboard is an overlay accessible from lobby or game.

import { useState, useEffect } from "react";
import { useNakama, getSavedUsername } from "./hooks/useNakama";
import { LoginPage } from "./pages/LoginPage";
import { LobbyPage } from "./pages/LobbyPage";
import { GamePage } from "./pages/GamePage";
import { LeaderboardPage } from "./pages/LeaderboardPage";

type Screen = "login" | "lobby" | "game" | "leaderboard";

export default function App() {
  const [username, setUsername] = useState<string | null>(() => getSavedUsername() || null);
  const [screen, setScreen] = useState<Screen>(getSavedUsername() ? "lobby" : "login");
  const [matchId, setMatchId] = useState<string | null>(null);
  const [prevScreen, setPrevScreen] = useState<Screen>("lobby");

  const { client, session, isConnected, error } = useNakama(username);

  // Once connected, move past login
  useEffect(() => {
    if (isConnected && screen === "login") {
      setScreen("lobby");
    }
  }, [isConnected, screen]);

  const handleLogin = (name: string) => {
    setUsername(name);
  };

  const handleMatchFound = (id: string) => {
    setMatchId(id);
    setScreen("game");
  };

  const handleLeaveGame = () => {
    setMatchId(null);
    setScreen("lobby");
  };

  const handlePlayAgain = () => {
    setMatchId(null);
    setScreen("lobby");
  };

  const openLeaderboard = () => {
    setPrevScreen(screen === "game" ? "game" : "lobby");
    setScreen("leaderboard");
  };

  const closeLeaderboard = () => {
    setScreen(prevScreen);
  };

  // ── Render ───────────────────────────────────────────────────────────────

  if (screen === "login" || !client || !session) {
    return (
      <div className="app">
        <LoginPage onLogin={handleLogin} />
        {error && <p className="global-error">{error}</p>}
        {username && !isConnected && !error && (
          <p className="global-hint">Connecting to server…</p>
        )}
      </div>
    );
  }

  if (screen === "leaderboard") {
    return (
      <div className="app">
        <LeaderboardPage
          client={client}
          session={session}
          onBack={closeLeaderboard}
        />
      </div>
    );
  }

  if (screen === "game" && matchId) {
    return (
      <div className="app">
        <GamePage
          client={client}
          session={session}
          matchId={matchId}
          username={username!}
          onLeave={handleLeaveGame}
          onPlayAgain={handlePlayAgain}
          onLeaderboard={openLeaderboard}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <LobbyPage
        client={client}
        session={session}
        username={username!}
        onMatchFound={handleMatchFound}
        onLeaderboard={openLeaderboard}
      />
    </div>
  );
}
