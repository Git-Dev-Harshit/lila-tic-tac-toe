import { useState } from "react";
import type { Client, Session } from "@heroiclabs/nakama-js";

interface Props {
  client: Client;
  session: Session;
  username: string;
  onMatchFound: (matchId: string) => void;
  onLeaderboard: () => void;
}

export function LobbyPage({ client, session, username, onMatchFound, onLeaderboard }: Props) {
  const [joining, setJoining] = useState(false);
  const [joinId, setJoinId] = useState("");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rpc = async (fn: string, body = "{}") => {
    const res: any = await client.rpc(session, fn, body);
    const p = typeof res.payload === "string" ? JSON.parse(res.payload) : (res.payload ?? res);
    return p;
  };

  // Auto-matchmaking: find a waiting match or create a new one
  const quickMatch = async () => {
    setJoining(true);
    setError(null);
    try {
      const p = await rpc("find_match");
      const id = p.matchId || p.match_id;
      if (!id) throw new Error("No match ID returned");
      onMatchFound(id);
    } catch (e: any) {
      setError(e?.message || "Failed to find match");
    } finally {
      setJoining(false);
    }
  };

  // Create a private room and show the code for sharing
  const createRoom = async () => {
    setJoining(true);
    setError(null);
    setCreatedId(null);
    try {
      const p = await rpc("create_room");
      const id = p.matchId || p.match_id;
      if (!id) throw new Error("No match ID returned");
      setCreatedId(id);
    } catch (e: any) {
      setError(e?.message || "Failed to create room");
    } finally {
      setJoining(false);
    }
  };

  const copyCode = () => {
    if (!createdId) return;
    navigator.clipboard.writeText(createdId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const joinRoom = () => {
    const id = joinId.trim();
    if (!id) return setError("Enter a match ID to join");
    onMatchFound(id);
  };

  return (
    <div className="page-center">
      <div className="card lobby-card">
        {/* Header */}
        <div className="lobby-header">
          <span className="logo-sm">LILA</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="username-pill">{username}</span>
            <button className="btn-ghost btn-sm" onClick={onLeaderboard}>
              Rankings
            </button>
          </div>
        </div>

        <h2>Game Lobby</h2>

        {/* Quick Match */}
        <div className="section">
          <button
            className="btn-primary btn-full"
            onClick={quickMatch}
            disabled={joining}
          >
            {joining ? "Finding match…" : "Quick Match"}
          </button>
          <p className="hint">Automatically paired with a waiting player</p>
        </div>

        <div className="divider">or</div>

        {/* Private Room */}
        <div className="section">
          <button
            className="btn-secondary btn-full"
            onClick={createRoom}
            disabled={joining}
          >
            Create Private Room
          </button>

          {createdId && (
            <div className="room-code-box">
              <p className="hint" style={{ marginBottom: 4 }}>Share this code with your friend:</p>
              <div className="room-code">{createdId}</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-secondary btn-sm" onClick={copyCode}>
                  {copied ? "Copied!" : "Copy Code"}
                </button>
                <button className="btn-primary btn-sm" onClick={() => onMatchFound(createdId)}>
                  Enter Room
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="divider">or</div>

        {/* Join by code */}
        <div className="section">
          <div className="input-row">
            <input
              type="text"
              placeholder="Paste match code"
              value={joinId}
              onChange={e => setJoinId(e.target.value)}
              onKeyDown={e => e.key === "Enter" && joinRoom()}
            />
            <button className="btn-secondary" onClick={joinRoom} disabled={joining}>
              Join
            </button>
          </div>
        </div>

        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}

export default LobbyPage;
