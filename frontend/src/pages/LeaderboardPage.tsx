import { useEffect, useState } from "react";
import type { Client, Session } from "@heroiclabs/nakama-js";

interface LeaderboardRecord {
  userId: string;
  username: string;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  maxStreak: number;
}

interface Props {
  client: Client;
  session: Session;
  onBack: () => void;
}

const MEDALS = ["🥇", "🥈", "🥉"];

export function LeaderboardPage({ client, session, onBack }: Props) {
  const [records, setRecords] = useState<LeaderboardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res: any = await client.rpc(session, "get_leaderboard", "{}");
        const payload = typeof res.payload === "string"
          ? JSON.parse(res.payload)
          : (res.payload ?? res);
        if (mounted) setRecords(payload.records ?? []);
      } catch (e: any) {
        if (mounted) setError(e?.message || "Failed to load leaderboard");
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, [client, session]);

  const myId = session.user_id;

  return (
    <div className="page-center">
      <div className="card leaderboard-card">
        <div className="card-header">
          <h2>Rankings</h2>
          <button className="btn-ghost btn-sm" onClick={onBack}>← Back</button>
        </div>

        {loading && <p className="hint" style={{ textAlign: "center", padding: 24 }}>Loading…</p>}
        {error && <p className="error-text" style={{ textAlign: "center" }}>{error}</p>}

        {!loading && records.length === 0 && !error && (
          <p className="hint" style={{ textAlign: "center", padding: 24 }}>
            No games played yet. Be the first!
          </p>
        )}

        {records.map((r, i) => {
          const isMe = r.userId === myId;
          return (
            <div key={r.userId} className={`leaderboard-row${isMe ? " leaderboard-row-me" : ""}`}>
              <span className={`rank ${i === 0 ? "rank-gold" : i === 1 ? "rank-silver" : i === 2 ? "rank-bronze" : ""}`}>
                {i < 3 ? MEDALS[i] : `#${i + 1}`}
              </span>

              <span className="lb-name">
                {r.username || "Unknown"}
                {isMe && <span className="you-badge">YOU</span>}
              </span>

              <div className="lb-stats">
                <span className="lb-score" title="Wins">{r.wins}W</span>
                <span className="lb-stat-dim" title="Losses">{r.losses}L</span>
                <span className="lb-stat-dim" title="Draws">{r.draws}D</span>
                {r.streak > 1 && (
                  <span className="lb-streak" title="Current streak">🔥{r.streak}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default LeaderboardPage;
