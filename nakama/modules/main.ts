// main.ts — Nakama server module for Tic-Tac-Toe
// Registers: match handler, RPC functions, leaderboard

const moduleName = "tictactoe";
const LEADERBOARD_ID = "global_wins";
const STATS_COLLECTION = "player_stats";
const STATS_KEY = "stats";
const TICK_RATE = 2;               // ticks per second
const TURN_TIMEOUT_SECONDS = 30;   // seconds per turn
const IDLE_TIMEOUT_TICKS = 120;    // 60s with no players before match ends

// ─────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────

interface MatchState {
  board: string[];
  marks: { [userId: string]: "X" | "O" };
  playerNames: { [userId: string]: string };
  turn: string;
  players: { [userId: string]: nkruntime.Presence };
  playerCount: number;
  winner: string | null;
  deadLettersCount: number;
  timerActive: boolean;
  turnStartTick: number;
  turnTimeoutTicks: number;
  gameOver: boolean;
}

interface PlayerStats {
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  maxStreak: number;
}

// ─────────────────────────────────────────────────────────
// MODULE INIT
// ─────────────────────────────────────────────────────────

function InitModule(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  initializer: nkruntime.Initializer
): Error | void {
  logger.info("=== TicTacToe module loading ===");

  initLeaderboard(ctx, logger, nk);

  initializer.registerMatch(moduleName, {
    matchInit,
    matchJoinAttempt,
    matchJoin,
    matchLeave,
    matchLoop,
    matchTerminate,
    matchSignal,
  });

  initializer.registerRpc("find_match", rpcFindMatch);
  initializer.registerRpc("create_room", rpcCreateRoom);
  initializer.registerRpc("get_leaderboard", rpcGetLeaderboard);
  initializer.registerRpc("get_my_stats", rpcGetMyStats);

  logger.info("=== TicTacToe module loaded ===");
}

// ─────────────────────────────────────────────────────────
// LEADERBOARD SETUP
// ─────────────────────────────────────────────────────────

function initLeaderboard(
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama
): void {
  try {
    nk.leaderboardCreate(
      LEADERBOARD_ID,
      false,
      nkruntime.SortOrder.DESCENDING,
      nkruntime.Operator.INCREMENTAL,
      nkruntime.ResetSchedule.NEVER,
      {}
    );
    logger.info("Leaderboard ready: %s", LEADERBOARD_ID);
  } catch (e) {
    logger.debug("Leaderboard already exists");
  }
}

// ─────────────────────────────────────────────────────────
// RPC: find_match — auto-matchmaking
// Finds a waiting match (1 player) or creates a new one.
// ─────────────────────────────────────────────────────────

let rpcFindMatch: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  // Look for an existing match waiting for a second player
  try {
    const matches = nk.matchList(10, true, null, 1, 1, "");
    if (matches && matches.length > 0) {
      const matchId = matches[0].matchId;
      logger.info("Auto-match: found waiting match %s", matchId);
      return JSON.stringify({ matchId });
    }
  } catch (e) {
    logger.warn("matchList failed: %s", e);
  }

  // No waiting match — create a fresh one
  const matchId = nk.matchCreate(moduleName, {});
  logger.info("Auto-match: created new match %s", matchId);
  return JSON.stringify({ matchId });
};

// ─────────────────────────────────────────────────────────
// RPC: create_room — private room
// ─────────────────────────────────────────────────────────

let rpcCreateRoom: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  const matchId = nk.matchCreate(moduleName, {});
  logger.info("Private room created: %s", matchId);
  return JSON.stringify({ matchId });
};

// ─────────────────────────────────────────────────────────
// RPC: get_leaderboard — top 10 with stats
// ─────────────────────────────────────────────────────────

let rpcGetLeaderboard: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  const result = nk.leaderboardRecordsList(LEADERBOARD_ID, [], 10, null, null);
  const records = result.records || [];

  // Batch-read storage stats for all users
  const readRequests = records.map(r => ({
    collection: STATS_COLLECTION,
    key: STATS_KEY,
    userId: r.ownerId,
  }));

  const statsMap: { [userId: string]: PlayerStats } = {};
  if (readRequests.length > 0) {
    try {
      const storageObjects = nk.storageRead(readRequests);
      for (const obj of storageObjects) {
        statsMap[obj.userId] = obj.value as PlayerStats;
      }
    } catch (e) {
      logger.warn("Failed to batch-read stats: %s", e);
    }
  }

  const enriched = records.map(r => {
    const stats = statsMap[r.ownerId] || { wins: 0, losses: 0, draws: 0, streak: 0, maxStreak: 0 };
    return {
      userId: r.ownerId,
      username: r.username,
      wins: r.score,
      losses: stats.losses,
      draws: stats.draws,
      streak: stats.streak,
      maxStreak: stats.maxStreak,
    };
  });

  return JSON.stringify({ records: enriched });
};

// ─────────────────────────────────────────────────────────
// RPC: get_my_stats — current player's stats
// ─────────────────────────────────────────────────────────

let rpcGetMyStats: nkruntime.RpcFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  payload: string
): string {
  const userId = ctx.userId;
  const defaultStats: PlayerStats = { wins: 0, losses: 0, draws: 0, streak: 0, maxStreak: 0 };

  if (!userId) return JSON.stringify(defaultStats);

  try {
    const reads = nk.storageRead([{ collection: STATS_COLLECTION, key: STATS_KEY, userId }]);
    if (reads.length > 0) return JSON.stringify(reads[0].value);
  } catch (e) {
    logger.warn("get_my_stats failed for %s: %s", userId, e);
  }

  return JSON.stringify(defaultStats);
};

// ─────────────────────────────────────────────────────────
// MATCH LIFECYCLE
// ─────────────────────────────────────────────────────────

let matchInit: nkruntime.MatchInitFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  params: { [key: string]: string }
): { state: MatchState; tickRate: number; label: string } {
  const state: MatchState = {
    board: Array(9).fill(""),
    marks: {},
    playerNames: {},
    turn: "",
    players: {},
    playerCount: 0,
    winner: null,
    deadLettersCount: 0,
    timerActive: false,
    turnStartTick: 0,
    turnTimeoutTicks: TURN_TIMEOUT_SECONDS * TICK_RATE,
    gameOver: false,
  };

  logger.debug("Match initialised");
  return { state, tickRate: TICK_RATE, label: "waiting" };
};

let matchJoinAttempt: nkruntime.MatchJoinAttemptFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  presence: nkruntime.Presence,
  metadata: { [key: string]: any }
): { state: nkruntime.MatchState; accept: boolean; rejectMessage?: string } | null {
  const s = state as MatchState;

  if (s.playerCount >= 2) {
    return { state: s, accept: false, rejectMessage: "Match is full" };
  }
  if (s.gameOver) {
    return { state: s, accept: false, rejectMessage: "Match has ended" };
  }

  return { state: s, accept: true };
};

let matchJoin: nkruntime.MatchJoinFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  presences: nkruntime.Presence[]
): { state: nkruntime.MatchState } | null {
  const s = state as MatchState;

  for (const presence of presences) {
    s.players[presence.userId] = presence;
    s.playerCount++;
    s.playerNames[presence.userId] = presence.username;

    // First player = X, second = O
    if (Object.keys(s.marks).length === 0) {
      s.marks[presence.userId] = "X";
    } else {
      s.marks[presence.userId] = "O";
    }

    logger.info("Player joined: %s (%s) as %s", presence.username, presence.userId, s.marks[presence.userId]);
  }

  // Broadcast waiting state when first player joins
  if (s.playerCount === 1) {
    broadcastState(dispatcher, s, tick, logger);
  }

  // Start game when both players have joined
  if (s.playerCount === 2) {
    s.turn = Object.keys(s.marks).find(id => s.marks[id] === "X") || "";
    s.timerActive = true;
    s.turnStartTick = tick;
    broadcastState(dispatcher, s, tick, logger);
  }

  return { state: s };
};

let matchLeave: nkruntime.MatchLeaveFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  presences: nkruntime.Presence[]
): { state: nkruntime.MatchState } | null {
  const s = state as MatchState;

  for (const presence of presences) {
    delete s.players[presence.userId];
    s.playerCount--;
    logger.info("Player left: %s", presence.username);

    // If a player leaves during an active game, the other player wins
    if (!s.gameOver && s.playerCount < 2) {
      s.gameOver = true;
      s.timerActive = false;
      const remainingId = Object.keys(s.players)[0];
      if (remainingId) {
        s.winner = remainingId;
        broadcastState(dispatcher, s, tick, logger);
        const winnerName = s.playerNames[remainingId] || "Unknown";
        updatePlayerStats(nk, logger, remainingId, winnerName, "win");
        updatePlayerStats(nk, logger, presence.userId, presence.username, "loss");
      }
    }
  }

  return { state: s };
};

// ─────────────────────────────────────────────────────────
// MATCH LOOP — runs TICK_RATE times per second
// ─────────────────────────────────────────────────────────

let matchLoop: nkruntime.MatchLoopFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  messages: nkruntime.MatchMessage[]
): { state: nkruntime.MatchState } | null {
  const s = state as MatchState;

  // No players — idle timeout
  if (s.playerCount === 0) {
    s.deadLettersCount++;
    if (s.deadLettersCount > IDLE_TIMEOUT_TICKS) {
      logger.info("Match ending — idle timeout");
      return null;
    }
    return { state: s };
  }

  // Process player moves
  for (const message of messages) {
    const senderId = message.sender.userId;
    let data: any;

    try {
      data = JSON.parse(nk.binaryToString(message.data));
    } catch (e) {
      logger.warn("Bad message from %s", senderId);
      continue;
    }

    if (data.type !== "move") continue;

    // ── Validate ───────────────────────────────────────
    if (s.gameOver) {
      sendError(dispatcher, message.sender, "Game is over");
      continue;
    }
    if (senderId !== s.turn) {
      sendError(dispatcher, message.sender, "Not your turn");
      continue;
    }

    const position = parseInt(data.position, 10);
    if (isNaN(position) || position < 0 || position > 8) {
      sendError(dispatcher, message.sender, "Invalid position");
      continue;
    }
    if (s.board[position] !== "") {
      sendError(dispatcher, message.sender, "Cell already occupied");
      continue;
    }

    // ── Apply move ─────────────────────────────────────
    s.board[position] = s.marks[senderId];
    logger.debug("Move: %s -> %d (%s)", senderId, position, s.marks[senderId]);

    // Check win
    const winnerId = checkWinner(s.board, s.marks);
    if (winnerId) {
      s.winner = winnerId;
      s.gameOver = true;
      s.timerActive = false;
      broadcastState(dispatcher, s, tick, logger);

      const winnerName = s.playerNames[winnerId] || "Unknown";
      const loserId = Object.keys(s.marks).find(id => id !== winnerId) || "";
      const loserName = s.playerNames[loserId] || "Unknown";

      updatePlayerStats(nk, logger, winnerId, winnerName, "win");
      if (loserId) updatePlayerStats(nk, logger, loserId, loserName, "loss");
      continue;
    }

    // Check draw
    if (s.board.every(cell => cell !== "")) {
      s.winner = "draw";
      s.gameOver = true;
      s.timerActive = false;
      broadcastState(dispatcher, s, tick, logger);

      for (const userId of Object.keys(s.marks)) {
        const name = s.playerNames[userId] || "Unknown";
        updatePlayerStats(nk, logger, userId, name, "draw");
      }
      continue;
    }

    // Switch turns
    s.turn = Object.keys(s.marks).find(id => id !== senderId) || "";
    s.turnStartTick = tick;
    broadcastState(dispatcher, s, tick, logger);
  }

  // ── Timer check ────────────────────────────────────
  if (s.timerActive && !s.gameOver && s.playerCount === 2) {
    const ticksElapsed = tick - s.turnStartTick;
    if (ticksElapsed >= s.turnTimeoutTicks) {
      logger.info("Timeout — player %s forfeited", s.turn);

      const forfeitedId = s.turn;
      const winnerId = Object.keys(s.marks).find(id => id !== forfeitedId) || "";

      s.winner = winnerId || "draw";
      s.gameOver = true;
      s.timerActive = false;

      broadcastState(dispatcher, s, tick, logger);

      if (winnerId) {
        const winnerName = s.playerNames[winnerId] || "Unknown";
        const loserName = s.playerNames[forfeitedId] || "Unknown";
        updatePlayerStats(nk, logger, winnerId, winnerName, "win");
        updatePlayerStats(nk, logger, forfeitedId, loserName, "loss");
      }
    }
  }

  return { state: s };
};

let matchTerminate: nkruntime.MatchTerminateFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  graceSeconds: number
): { state: nkruntime.MatchState } | null {
  logger.info("Match terminating");
  return { state };
};

let matchSignal: nkruntime.MatchSignalFunction = function (
  ctx: nkruntime.Context,
  logger: nkruntime.Logger,
  nk: nkruntime.Nakama,
  dispatcher: nkruntime.MatchDispatcher,
  tick: number,
  state: nkruntime.MatchState,
  data: string
): { state: nkruntime.MatchState; data?: string } | null {
  return { state };
};

// ─────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────

// Broadcasts the full game state to all players.
// FIX: computes actual secondsRemaining from tick count.
function broadcastState(
  dispatcher: nkruntime.MatchDispatcher,
  state: MatchState,
  tick: number,
  logger: nkruntime.Logger
): void {
  const ticksElapsed = tick - state.turnStartTick;
  const secondsRemaining = state.timerActive && !state.gameOver
    ? Math.max(0, Math.floor((state.turnTimeoutTicks - ticksElapsed) / TICK_RATE))
    : 0;

  const payload = {
    board: state.board,
    marks: state.marks,
    playerNames: state.playerNames,
    playerCount: state.playerCount,
    turn: state.turn,
    winner: state.winner,
    gameOver: state.gameOver,
    timerActive: state.timerActive,
    secondsRemaining,
  };

  try {
    dispatcher.broadcastMessage(
      1,                     // opCode 1 = game state
      JSON.stringify(payload),
      null,                  // null = all presences
      null,
      true                   // reliable
    );
  } catch (e) {
    logger.warn("Broadcast failed: %s", e);
  }
}

// Sends an error to one specific player.
function sendError(
  dispatcher: nkruntime.MatchDispatcher,
  presence: nkruntime.Presence,
  message: string
): void {
  try {
    dispatcher.broadcastMessage(
      2,
      JSON.stringify({ type: "error", message }),
      [presence],
      null,
      true
    );
  } catch (_) {}
}

// Returns winning userId or null.
function checkWinner(
  board: string[],
  marks: { [userId: string]: "X" | "O" }
): string | null {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[b] === board[c]) {
      const mark = board[a];
      return Object.keys(marks).find(id => marks[id] === mark) || null;
    }
  }
  return null;
}

// Reads, updates, and writes player stats to Nakama storage.
// Also writes to the wins leaderboard on a win.
function updatePlayerStats(
  nk: nkruntime.Nakama,
  logger: nkruntime.Logger,
  userId: string,
  username: string,
  result: "win" | "loss" | "draw"
): void {
  let stats: PlayerStats = { wins: 0, losses: 0, draws: 0, streak: 0, maxStreak: 0 };

  try {
    const reads = nk.storageRead([{ collection: STATS_COLLECTION, key: STATS_KEY, userId }]);
    if (reads.length > 0) {
      stats = reads[0].value as PlayerStats;
    }
  } catch (e) {
    logger.warn("Stats read failed for %s: %s", userId, e);
  }

  if (result === "win") {
    stats.wins = (stats.wins || 0) + 1;
    stats.streak = (stats.streak || 0) + 1;
    stats.maxStreak = Math.max(stats.maxStreak || 0, stats.streak);
    // Update global leaderboard
    try {
      nk.leaderboardRecordWrite(LEADERBOARD_ID, userId, username, 1, 0, {});
    } catch (e) {
      logger.warn("Leaderboard write failed for %s: %s", userId, e);
    }
  } else if (result === "loss") {
    stats.losses = (stats.losses || 0) + 1;
    stats.streak = 0;
  } else {
    stats.draws = (stats.draws || 0) + 1;
    stats.streak = 0;
  }

  try {
    nk.storageWrite([{
      collection: STATS_COLLECTION,
      key: STATS_KEY,
      userId,
      value: stats,
      permissionRead: 2,
      permissionWrite: 0,
    }]);
  } catch (e) {
    logger.warn("Stats write failed for %s: %s", userId, e);
  }
}
