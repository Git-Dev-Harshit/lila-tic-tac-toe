// Nakama server runtime type declarations
// Source: https://github.com/heroiclabs/nakama-common/tree/main/runtime

declare namespace nkruntime {
  // ── Enums ────────────────────────────────────────────────────────────────

  const enum Operator {
    BEST = 0,
    SET = 1,
    INCREMENTAL = 2,
    DECREMENTAL = 3,
  }

  const enum SortOrder {
    ASCENDING = 0,
    DESCENDING = 1,
  }

  const enum ResetSchedule {
    NEVER = "",
    DAILY = "0 0 * * *",
    WEEKLY = "0 0 * * 1",
    MONTHLY = "0 0 1 * *",
  }

  // ── Core objects ─────────────────────────────────────────────────────────

  interface Context {
    env: { [key: string]: string };
    executionMode: string;
    node: string;
    version: string;
    headers: { [key: string]: string[] };
    queryParams: { [key: string]: string[] };
    userId: string;
    username: string;
    vars: { [key: string]: string };
    userSessionExp: number;
    sessionId: string;
    clientIp: string;
    clientPort: string;
    matchId: string;
    matchNode: string;
    matchLabel: string;
    matchTickRate: number;
  }

  interface Logger {
    debug(msg: string, ...params: any[]): void;
    info(msg: string, ...params: any[]): void;
    warn(msg: string, ...params: any[]): void;
    error(msg: string, ...params: any[]): void;
  }

  interface Presence {
    userId: string;
    sessionId: string;
    username: string;
    node: string;
    status: string;
  }

  // ── Match ─────────────────────────────────────────────────────────────────

  interface MatchState { [key: string]: any; }

  interface Match {
    matchId: string;
    authoritative: boolean;
    label: string;
    size: number;
    tickRate: number;
    handlerName: string;
  }

  interface MatchMessage {
    sender: Presence;
    persistence: boolean;
    status: string;
    opCode: number;
    data: Uint8Array;
    reliable: boolean;
    receiveTimeMs: number;
  }

  interface MatchDispatcher {
    broadcastMessage(
      opCode: number,
      data: string | null,
      presences: Presence[] | null,
      sender: Presence | null,
      reliable?: boolean
    ): void;
    matchKick(presences: Presence[]): void;
    matchLabelUpdate(label: string): void;
  }

  // ── Match handler function types ─────────────────────────────────────────

  type MatchInitFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    params: { [key: string]: string }
  ) => { state: MatchState; tickRate: number; label: string };

  type MatchJoinAttemptFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    presence: Presence,
    metadata: { [key: string]: any }
  ) => { state: MatchState; accept: boolean; rejectMessage?: string } | null;

  type MatchJoinFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    presences: Presence[]
  ) => { state: MatchState } | null;

  type MatchLeaveFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    presences: Presence[]
  ) => { state: MatchState } | null;

  type MatchLoopFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    messages: MatchMessage[]
  ) => { state: MatchState; label?: string } | null;

  type MatchTerminateFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    graceSeconds: number
  ) => { state: MatchState } | null;

  type MatchSignalFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    dispatcher: MatchDispatcher,
    tick: number,
    state: MatchState,
    data: string
  ) => { state: MatchState; data?: string } | null;

  type RpcFunction = (
    ctx: Context,
    logger: Logger,
    nk: Nakama,
    payload: string
  ) => string;

  // ── Initializer ───────────────────────────────────────────────────────────

  interface MatchHandler {
    matchInit: MatchInitFunction;
    matchJoinAttempt: MatchJoinAttemptFunction;
    matchJoin: MatchJoinFunction;
    matchLeave: MatchLeaveFunction;
    matchLoop: MatchLoopFunction;
    matchTerminate: MatchTerminateFunction;
    matchSignal: MatchSignalFunction;
  }

  interface Initializer {
    registerRpc(id: string, func: RpcFunction): void;
    registerMatch(id: string, handlers: MatchHandler): void;
    registerBeforeRt(id: string, func: Function): void;
    registerAfterRt(id: string, func: Function): void;
  }

  // ── Storage ───────────────────────────────────────────────────────────────

  interface StorageReadRequest {
    collection: string;
    key: string;
    userId: string;
  }

  interface StorageWriteRequest {
    collection: string;
    key: string;
    userId: string;
    value: object;
    version?: string;
    permissionRead: number;
    permissionWrite: number;
  }

  interface StorageObject {
    collection: string;
    key: string;
    userId: string;
    value: { [key: string]: any };
    version: string;
    permissionRead: number;
    permissionWrite: number;
    createTime: number;
    updateTime: number;
  }

  // ── Leaderboard ───────────────────────────────────────────────────────────

  interface LeaderboardRecord {
    leaderboardId: string;
    ownerId: string;
    username: string;
    score: number;
    subscore: number;
    numScore: number;
    metadata: { [key: string]: any };
    createTime: number;
    updateTime: number;
    expiryTime: number;
    rank: number;
  }

  interface LeaderboardRecordList {
    records: LeaderboardRecord[];
    ownerRecords: LeaderboardRecord[];
    nextCursor: string;
    prevCursor: string;
  }

  // ── Nakama runtime API ────────────────────────────────────────────────────

  interface Nakama {
    // Match
    matchCreate(module: string, params?: { [key: string]: string }): string;
    matchList(
      limit: number,
      authoritative?: boolean,
      label?: string | null,
      minSize?: number | null,
      maxSize?: number | null,
      query?: string
    ): Match[];
    matchGet(matchId: string): Match | null;

    // Leaderboard
    leaderboardCreate(
      id: string,
      authoritative: boolean,
      sortOrder: SortOrder,
      operator: Operator,
      resetSchedule: string,
      metadata: { [key: string]: any }
    ): void;
    leaderboardRecordWrite(
      id: string,
      ownerId: string,
      username: string,
      score: number,
      subscore: number,
      metadata: { [key: string]: any }
    ): LeaderboardRecord;
    leaderboardRecordsList(
      id: string,
      ownerIds: string[],
      limit: number,
      cursor: string | null,
      expiry: number | null
    ): LeaderboardRecordList;
    leaderboardDelete(id: string): void;

    // Storage
    storageRead(reads: StorageReadRequest[]): StorageObject[];
    storageWrite(writes: StorageWriteRequest[]): void;
    storageDelete(deletes: StorageReadRequest[]): void;

    // Users
    usersGetId(userIds: string[]): { [key: string]: any }[];
    usersGetUsername(usernames: string[]): { [key: string]: any }[];

    // Accounts
    accountGetId(userId: string): { [key: string]: any };

    // Utility
    uuidv4(): string;
    binaryToString(data: Uint8Array): string;
    stringToBinary(str: string): Uint8Array;

    // Notifications
    notificationsSend(notifications: {
      code: number;
      content: { [key: string]: any };
      persistent: boolean;
      receiverId: string;
      senderId: string | null;
      subject: string;
    }[]): void;

    // Logger helpers
    logger: Logger;
  }
}
