// src/hooks/useGameSocket.ts
// Manages the real-time WebSocket connection for a match.
// Handles: join, receive state/errors, send moves, local timer countdown.

import { useState, useEffect, useRef, useCallback } from "react";
import { Client, Session } from "@heroiclabs/nakama-js";
import type { Socket } from "@heroiclabs/nakama-js";

export interface GameState {
  board: string[];                        // 9 cells: "", "X", or "O"
  marks: Record<string, "X" | "O">;      // userId → mark
  playerNames: Record<string, string>;    // userId → display name
  playerCount: number;                    // 0, 1, or 2
  turn: string;                           // userId of current player
  winner: string | null;                  // userId, "draw", or null
  gameOver: boolean;
  timerActive: boolean;
  secondsRemaining: number;
}

const INITIAL_STATE: GameState = {
  board: Array(9).fill(""),
  marks: {},
  playerNames: {},
  playerCount: 0,
  turn: "",
  winner: null,
  gameOver: false,
  timerActive: false,
  secondsRemaining: 30,
};

export function useGameSocket(
  client: Client | null,
  session: Session | null,
  matchId: string | null
) {
  const [gameState, setGameState] = useState<GameState>(INITIAL_STATE);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const secondsRef = useRef(30);

  // Client-side countdown — server sends the authoritative secondsRemaining
  // on each state update; we count down locally between broadcasts for smooth UI.
  const startTimer = useCallback((seconds: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    secondsRef.current = seconds;
    setGameState(prev => ({ ...prev, secondsRemaining: seconds }));

    timerRef.current = setInterval(() => {
      secondsRef.current = Math.max(0, secondsRef.current - 1);
      setGameState(prev => ({ ...prev, secondsRemaining: secondsRef.current }));
      if (secondsRef.current <= 0) clearInterval(timerRef.current!);
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => {
    if (!client || !session || !matchId) return;

    let mounted = true;

    async function openSocket() {
      try {
        const useSSL = import.meta.env.VITE_NAKAMA_USE_SSL === "true";
        const socket = client!.createSocket(useSSL, false);
        socketRef.current = socket;

        socket.onmatchdata = (matchData) => {
          if (!mounted) return;
          let data: any;
          try {
            data = JSON.parse(new TextDecoder().decode(matchData.data));
          } catch {
            return;
          }

          if (matchData.op_code === 1) {
            // Full game state from server — server now sends accurate secondsRemaining
            setGameState({
              board: data.board ?? Array(9).fill(""),
              marks: data.marks ?? {},
              playerNames: data.playerNames ?? {},
              playerCount: data.playerCount ?? 0,
              turn: data.turn ?? "",
              winner: data.winner ?? null,
              gameOver: data.gameOver ?? false,
              timerActive: data.timerActive ?? false,
              secondsRemaining: data.secondsRemaining ?? 0,
            });

            if (data.timerActive && !data.gameOver) {
              startTimer(data.secondsRemaining);
            } else {
              stopTimer();
            }
          }

          if (matchData.op_code === 2) {
            // Server error (e.g. invalid move)
            setError(data.message || "Server error");
            setTimeout(() => setError(null), 3000);
          }
        };

        socket.ondisconnect = () => {
          if (mounted) setConnected(false);
        };

        await socket.connect(session!, false);
        await socket.joinMatch(matchId!);

        if (mounted) setConnected(true);
      } catch (err: any) {
        if (mounted) setError(err?.message || "Failed to connect to match");
      }
    }

    openSocket();

    return () => {
      mounted = false;
      stopTimer();
      socketRef.current?.disconnect(false);
    };
  }, [client, session, matchId, startTimer, stopTimer]);

  const sendMove = useCallback((position: number) => {
    if (!socketRef.current || !matchId) return;
    socketRef.current.sendMatchState(
      matchId,
      0,
      JSON.stringify({ type: "move", position: position.toString() })
    );
  }, [matchId]);

  return { gameState, connected, error, sendMove };
}
