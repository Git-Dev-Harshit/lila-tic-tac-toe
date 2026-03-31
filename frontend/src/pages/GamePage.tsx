import { useState } from "react";
import type { Client, Session } from "@heroiclabs/nakama-js";
import { useGameSocket } from "../hooks/useGameSocket";

interface Props {
  client: Client;
  session: Session;
  matchId: string;
  username: string;
  onLeave: () => void;
  onPlayAgain: () => void;
  onLeaderboard: () => void;
}

export function GamePage({ client, session, matchId, username, onLeave, onPlayAgain, onLeaderboard }: Props) {
  const { gameState, connected, error, sendMove } = useGameSocket(client, session, matchId);
  const [copied, setCopied] = useState(false);

  const myId = session.user_id!;
  const myMark = gameState.marks[myId] || "";
  const isMyTurn = gameState.turn === myId && !gameState.gameOver;
  const waiting = gameState.playerCount < 2 && !gameState.gameOver;

  // Opponent info
  const opponentId = Object.keys(gameState.marks).find(id => id !== myId) || "";
  const opponentName = opponentId ? (gameState.playerNames[opponentId] || "Opponent") : "Waiting…";
  const opponentMark = opponentId ? gameState.marks[opponentId] : "";

  // Result
  const isWin = gameState.gameOver && gameState.winner === myId;
  const isDraw = gameState.gameOver && gameState.winner === "draw";

  const copyMatchId = () => {
    navigator.clipboard.writeText(matchId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const timerPct = Math.round((gameState.secondsRemaining / 30) * 100);
  const timerDanger = gameState.secondsRemaining <= 10;

  return (
    <div className="page-center">
      <div className="card game-card">

        {/* Header: player pills */}
        <div className="game-header">
          <div className={`player-pill ${myMark === "X" ? "pill-x" : "pill-o"}`}>
            {isMyTurn && <span className="turn-dot" />}
            <span className="mark">{myMark}</span>
            <span>{username}</span>
          </div>

          <span className="vs">VS</span>

          <div className={`player-pill ${opponentMark === "X" ? "pill-x" : "pill-o"}`}>
            {!isMyTurn && !waiting && gameState.playerCount === 2 && !gameState.gameOver && (
              <span className="turn-dot" />
            )}
            {opponentMark && <span className="mark">{opponentMark}</span>}
            <span>{opponentName}</span>
          </div>
        </div>

        {/* Connection / waiting status */}
        {!connected && (
          <p className="turn-status">Connecting…</p>
        )}
        {connected && waiting && (
          <div className="waiting-state">
            <div className="waiting-spinner" />
            <p>Waiting for opponent…</p>
            <div className="room-code-box" style={{ marginTop: 12 }}>
              <p className="hint">Share match code:</p>
              <div className="room-code">{matchId}</div>
              <button className="btn-secondary btn-sm" onClick={copyMatchId}>
                {copied ? "Copied!" : "Copy Code"}
              </button>
            </div>
          </div>
        )}

        {/* Timer bar */}
        {connected && !waiting && gameState.timerActive && !gameState.gameOver && (
          <div className="timer-container">
            <div className="timer-bar-track">
              <div
                className={`timer-bar-fill ${timerDanger ? "timer-danger" : ""}`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
            <span className={`timer-label ${timerDanger ? "timer-label-danger" : ""}`}>
              {isMyTurn ? "Your turn — " : ""}
              {gameState.secondsRemaining}s
            </span>
          </div>
        )}

        {/* Board */}
        {connected && !waiting && (
          <div className="board">
            {gameState.board.map((cell, idx) => {
              const clickable = !cell && !gameState.gameOver && isMyTurn;
              return (
                <button
                  key={idx}
                  className={[
                    "cell",
                    cell === "X" ? "cell-x" : cell === "O" ? "cell-o" : "",
                    clickable ? "cell-clickable" : "",
                  ].join(" ")}
                  onClick={() => clickable && sendMove(idx)}
                  disabled={!clickable}
                >
                  {cell && (
                    <span className={`mark-large ${cell === "X" ? "x-mark" : "o-mark"}`}>
                      {cell}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Turn status text */}
        {connected && !waiting && !gameState.gameOver && (
          <p className="turn-status">
            {isMyTurn ? "Your turn" : `${opponentName}'s turn`}
          </p>
        )}

        {/* Error toast */}
        {error && <p className="error-text" style={{ textAlign: "center" }}>{error}</p>}

        {/* Actions */}
        <div className="game-actions">
          <button className="btn-ghost btn-sm" onClick={onLeave}>Leave</button>
        </div>
      </div>

      {/* Win / Lose / Draw overlay */}
      {gameState.gameOver && (
        <div className="overlay">
          <div className="overlay-card">
            <div className="result-mark">
              {isWin ? "🏆" : isDraw ? "🤝" : "💀"}
            </div>
            <p className={`result-label ${isWin ? "win" : isDraw ? "draw" : "lose"}`}>
              {isWin ? "You Won!" : isDraw ? "Draw!" : "You Lost"}
            </p>
            <p className="result-sub">
              {isWin
                ? `You beat ${opponentName}`
                : isDraw
                ? "Great game!"
                : `${opponentName} wins this round`}
            </p>
            <div className="overlay-actions">
              <button className="btn-primary" onClick={onPlayAgain}>
                Play Again
              </button>
              <button className="btn-secondary" onClick={onLeaderboard}>
                Rankings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default GamePage;
