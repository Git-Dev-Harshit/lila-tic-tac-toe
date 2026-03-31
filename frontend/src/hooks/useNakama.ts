// src/hooks/useNakama.ts
// Manages Nakama client creation, device-based auth, and session.
// Username is persisted to localStorage so it survives page reloads.

import { useState, useEffect } from "react";
import { Client, Session } from "@heroiclabs/nakama-js";

const NAKAMA_HOST = import.meta.env.VITE_NAKAMA_HOST || "localhost";
const NAKAMA_PORT = import.meta.env.VITE_NAKAMA_PORT || "7349";
const NAKAMA_USE_SSL = import.meta.env.VITE_NAKAMA_USE_SSL === "true";
const SERVER_KEY = import.meta.env.VITE_NAKAMA_SERVER_KEY || "defaultkey";

export interface NakamaState {
  client: Client | null;
  session: Session | null;
  isConnected: boolean;
  error: string | null;
}

export function useNakama(username: string | null) {
  const [state, setState] = useState<NakamaState>({
    client: null,
    session: null,
    isConnected: false,
    error: null,
  });

  useEffect(() => {
    if (!username) return;

    // Persist username so it survives page reloads
    localStorage.setItem("nakama_username", username);

    async function connect() {
      try {
        const client = new Client(SERVER_KEY, NAKAMA_HOST, NAKAMA_PORT, NAKAMA_USE_SSL);

        // Stable device ID — same player across visits
        let deviceId = localStorage.getItem("nakama_device_id");
        if (!deviceId) {
          deviceId = crypto.randomUUID();
          localStorage.setItem("nakama_device_id", deviceId);
        }

        // true = create account if not exists; username used as display name
        const session = await client.authenticateDevice(deviceId, true, username);

        setState({ client, session, isConnected: true, error: null });
      } catch (err: any) {
        setState(prev => ({
          ...prev,
          error: err?.message || "Failed to connect to server",
          isConnected: false,
        }));
      }
    }

    connect();
  }, [username]);

  return state;
}

/** Returns the last username saved in localStorage (or empty string). */
export function getSavedUsername(): string {
  return localStorage.getItem("nakama_username") || "";
}
