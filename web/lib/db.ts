import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql, eq, desc, and } from "drizzle-orm";

const DATA_DIR = join(process.cwd(), "data");
const DB_PATH = process.env.TOKTRA_DB_PATH ?? join(DATA_DIR, "toktra.db");

export const steps = sqliteTable(
  "steps",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: text("user_id").notNull().default("local"),
    agentId: text("agent_id").notNull(),
    sessionId: text("session_id").notNull(),
    stepId: text("step_id").notNull(),
    type: text("type").notNull(),
    tsStart: integer("ts_start").notNull(),
    durationMs: integer("duration_ms").notNull(),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    actionHash: text("action_hash").notNull(),
    status: text("status").notNull().default("ok"),
  },
  (table) => ({
    userStepUnique: uniqueIndex("idx_steps_user_step").on(
      table.userId,
      table.stepId,
    ),
  }),
);

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").primaryKey(),
  webhookUrl: text("webhook_url").default(""),
});

export const apiKeys = sqliteTable("api_keys", {
  keyHash: text("key_hash").primaryKey(),
  keyPrefix: text("key_prefix").notNull(),
  userId: text("user_id").notNull(),
  createdAt: integer("created_at").notNull(),
});

let _db: ReturnType<typeof drizzle> | null = null;
let _sqlite: Database.Database | null = null;

export function resetDb() {
  if (_sqlite) {
    try {
      _sqlite.close();
    } catch {
      // ignore
    }
  }
  _db = null;
  _sqlite = null;
}

function hashApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey).digest("hex");
}

function migrateSchema(sqlite: Database.Database) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS steps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'local',
      agent_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      step_id TEXT NOT NULL,
      type TEXT NOT NULL,
      ts_start INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      tokens_in INTEGER DEFAULT 0,
      tokens_out INTEGER DEFAULT 0,
      action_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ok',
      UNIQUE(user_id, step_id)
    );
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      webhook_url TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS api_keys (
      key_hash TEXT PRIMARY KEY,
      key_prefix TEXT NOT NULL,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  // Migrate old UNIQUE(step_id) → UNIQUE(user_id, step_id)
  const stepIndexes = sqlite
    .prepare(`SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name='steps'`)
    .all() as Array<{ sql: string | null }>;
  const hasOldUnique = sqlite
    .prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='steps'`)
    .get() as { sql: string | null } | undefined;

  const needsCompositeUnique =
    hasOldUnique?.sql?.includes("step_id TEXT NOT NULL UNIQUE") ||
    !stepIndexes.some((i) => i.sql?.includes("idx_steps_user_step"));

  if (needsCompositeUnique && hasOldUnique?.sql?.includes("step_id TEXT NOT NULL UNIQUE")) {
    sqlite.exec(`
      BEGIN;
      CREATE TABLE steps_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL DEFAULT 'local',
        agent_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        step_id TEXT NOT NULL,
        type TEXT NOT NULL,
        ts_start INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        tokens_in INTEGER DEFAULT 0,
        tokens_out INTEGER DEFAULT 0,
        action_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ok',
        UNIQUE(user_id, step_id)
      );
      INSERT OR IGNORE INTO steps_new
        (id, user_id, agent_id, session_id, step_id, type, ts_start, duration_ms, tokens_in, tokens_out, action_hash, status)
      SELECT id, user_id, agent_id, session_id, step_id, type, ts_start, duration_ms, tokens_in, tokens_out, action_hash, status
      FROM steps;
      DROP TABLE steps;
      ALTER TABLE steps_new RENAME TO steps;
      COMMIT;
    `);
  }

  sqlite.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_steps_user_step ON steps(user_id, step_id);
    CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);
    CREATE INDEX IF NOT EXISTS idx_steps_user_session ON steps(user_id, session_id);
    CREATE INDEX IF NOT EXISTS idx_steps_user_ts ON steps(user_id, ts_start DESC);
    CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
  `);

  // Drop legacy plaintext api_key column from user_settings if present
  const settingsInfo = sqlite.prepare(`PRAGMA table_info(user_settings)`).all() as Array<{
    name: string;
  }>;
  if (settingsInfo.some((c) => c.name === "api_key")) {
    sqlite.exec(`
      BEGIN;
      CREATE TABLE user_settings_new (
        user_id TEXT PRIMARY KEY,
        webhook_url TEXT DEFAULT ''
      );
      INSERT INTO user_settings_new (user_id, webhook_url)
      SELECT user_id, COALESCE(webhook_url, '') FROM user_settings;
      DROP TABLE user_settings;
      ALTER TABLE user_settings_new RENAME TO user_settings;
      COMMIT;
    `);
  }

  // Migrate old plaintext api_keys(key) → hashed schema if needed
  const apiKeyInfo = sqlite.prepare(`PRAGMA table_info(api_keys)`).all() as Array<{
    name: string;
  }>;
  if (apiKeyInfo.some((c) => c.name === "key") && !apiKeyInfo.some((c) => c.name === "key_hash")) {
    sqlite.exec(`
      BEGIN;
      CREATE TABLE api_keys_new (
        key_hash TEXT PRIMARY KEY,
        key_prefix TEXT NOT NULL,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      DROP TABLE api_keys;
      ALTER TABLE api_keys_new RENAME TO api_keys;
      COMMIT;
    `);
  }
}

function ensureLocalApiKey(sqlite: Database.Database) {
  const envKey = process.env.TOKTRA_API_KEY;
  if (!envKey) return;

  const keyHash = hashApiKey(envKey);
  const existing = sqlite
    .prepare(`SELECT key_hash FROM api_keys WHERE key_hash = ?`)
    .get(keyHash) as { key_hash: string } | undefined;

  if (!existing) {
    sqlite
      .prepare(
        `INSERT INTO api_keys (key_hash, key_prefix, user_id, created_at) VALUES (?, ?, ?, ?)`,
      )
      .run(keyHash, envKey.slice(0, 8), "local", Date.now());
  }
}

export function getDb() {
  if (!_db) {
    const dir = dirname(DB_PATH);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const sqlite = new Database(DB_PATH);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("busy_timeout = 5000");
    migrateSchema(sqlite);
    ensureLocalApiKey(sqlite);
    _sqlite = sqlite;
    _db = drizzle(sqlite);
  }
  return _db;
}

export type SessionSummary = {
  session_id: string;
  agent_id: string;
  user_id: string;
  tokens_in: number;
  tokens_out: number;
  ts_start: number;
  ts_end: number;
  duration_ms: number;
  status: "ok" | "error" | "loop";
  step_count: number;
};

export async function listSessions(userId: string): Promise<SessionSummary[]> {
  const db = getDb();
  const rows = await db
    .select({
      sessionId: steps.sessionId,
      agentId: steps.agentId,
      userId: steps.userId,
      tokensIn: sql<number>`COALESCE(SUM(${steps.tokensIn}), 0)`,
      tokensOut: sql<number>`COALESCE(SUM(${steps.tokensOut}), 0)`,
      tsStart: sql<number>`MIN(${steps.tsStart})`,
      tsEnd: sql<number>`MAX(${steps.tsStart} + ${steps.durationMs})`,
      loopCount: sql<number>`SUM(CASE WHEN ${steps.status} = 'loop' THEN 1 ELSE 0 END)`,
      errorCount: sql<number>`SUM(CASE WHEN ${steps.status} = 'error' THEN 1 ELSE 0 END)`,
      stepCount: sql<number>`COUNT(*)`,
    })
    .from(steps)
    .where(eq(steps.userId, userId))
    .groupBy(steps.sessionId)
    .orderBy(desc(sql`MAX(${steps.tsStart})`));

  return rows.map((r) => ({
    session_id: r.sessionId,
    agent_id: r.agentId,
    user_id: r.userId,
    tokens_in: Number(r.tokensIn),
    tokens_out: Number(r.tokensOut),
    ts_start: Number(r.tsStart),
    ts_end: Number(r.tsEnd),
    duration_ms: Number(r.tsEnd) - Number(r.tsStart),
    status:
      Number(r.loopCount) > 0
        ? "loop"
        : Number(r.errorCount) > 0
          ? "error"
          : "ok",
    step_count: Number(r.stepCount),
  }));
}

export async function getSessionSteps(sessionId: string, userId: string) {
  const db = getDb();
  return db
    .select()
    .from(steps)
    .where(and(eq(steps.sessionId, sessionId), eq(steps.userId, userId)))
    .orderBy(steps.tsStart);
}

export async function insertSteps(
  userId: string,
  batch: Array<{
    agent_id: string;
    session_id: string;
    step_id: string;
    type: string;
    ts_start: number;
    duration_ms: number;
    tokens_in: number;
    tokens_out: number;
    action_hash: string;
    status: string;
  }>,
) {
  getDb();
  if (!_sqlite) throw new Error("Database not initialized");

  const stmt = _sqlite.prepare(`
    INSERT INTO steps
      (user_id, agent_id, session_id, step_id, type, ts_start, duration_ms, tokens_in, tokens_out, action_hash, status)
    VALUES
      (@user_id, @agent_id, @session_id, @step_id, @type, @ts_start, @duration_ms, @tokens_in, @tokens_out, @action_hash, @status)
    ON CONFLICT(user_id, step_id) DO UPDATE SET
      status = excluded.status,
      tokens_in = excluded.tokens_in,
      tokens_out = excluded.tokens_out,
      duration_ms = excluded.duration_ms,
      action_hash = excluded.action_hash,
      type = excluded.type,
      agent_id = excluded.agent_id,
      session_id = excluded.session_id,
      ts_start = excluded.ts_start
  `);

  const insertMany = _sqlite.transaction(
    (
      rows: Array<{
        user_id: string;
        agent_id: string;
        session_id: string;
        step_id: string;
        type: string;
        ts_start: number;
        duration_ms: number;
        tokens_in: number;
        tokens_out: number;
        action_hash: string;
        status: string;
      }>,
    ) => {
      for (const row of rows) {
        stmt.run(row);
      }
    },
  );

  insertMany(
    batch.map((step) => ({
      user_id: userId,
      agent_id: step.agent_id,
      session_id: step.session_id,
      step_id: step.step_id,
      type: step.type,
      ts_start: step.ts_start,
      duration_ms: step.duration_ms,
      tokens_in: step.tokens_in,
      tokens_out: step.tokens_out,
      action_hash: step.action_hash,
      status: step.status,
    })),
  );
}

/** Rejects empty keys. Returns user_id or null. */
export async function resolveUserFromApiKey(
  apiKey: string,
): Promise<string | null> {
  if (!apiKey) return null;

  const db = getDb();
  const keyHash = hashApiKey(apiKey);
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.keyHash, keyHash))
    .limit(1);

  return rows[0]?.userId ?? null;
}

export async function getUserSettings(userId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  return rows[0] ?? { userId, webhookUrl: "" };
}

export async function upsertUserSettings(userId: string, webhookUrl: string) {
  const db = getDb();
  await db
    .insert(userSettings)
    .values({ userId, webhookUrl })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { webhookUrl },
    });
}

export type ApiKeyInfo = {
  key_prefix: string;
  created_at: number;
};

export async function listApiKeys(userId: string): Promise<ApiKeyInfo[]> {
  const db = getDb();
  const rows = await db
    .select({
      keyPrefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .orderBy(desc(apiKeys.createdAt));

  return rows.map((r) => ({
    key_prefix: r.keyPrefix,
    created_at: r.createdAt,
  }));
}

/** Creates a new API key for the user. Returns the raw key once. */
export async function createApiKey(
  userId: string,
): Promise<{ key: string; key_prefix: string }> {
  const db = getDb();
  const key = `tok_${randomBytes(24).toString("hex")}`;
  const keyHash = hashApiKey(key);
  const keyPrefix = key.slice(0, 12);

  await db.insert(apiKeys).values({
    keyHash,
    keyPrefix,
    userId,
    createdAt: Date.now(),
  });

  return { key, key_prefix: keyPrefix };
}

export async function revokeApiKeys(userId: string): Promise<number> {
  const db = getDb();
  const result = await db.delete(apiKeys).where(eq(apiKeys.userId, userId));
  return Number(result.changes ?? 0);
}

/** For tests: insert a known API key hash mapping. */
export async function upsertApiKeyForUser(
  userId: string,
  rawKey: string,
): Promise<void> {
  const db = getDb();
  const keyHash = hashApiKey(rawKey);
  await db
    .insert(apiKeys)
    .values({
      keyHash,
      keyPrefix: rawKey.slice(0, 12),
      userId,
      createdAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: apiKeys.keyHash,
      set: { userId, keyPrefix: rawKey.slice(0, 12) },
    });
}
