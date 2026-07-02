import { mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql, eq, desc, and } from "drizzle-orm";

const DATA_DIR = join(process.cwd(), "data");
const DB_PATH = process.env.TOKTRA_DB_PATH ?? join(DATA_DIR, "toktra.db");

export const steps = sqliteTable("steps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().default("local"),
  agentId: text("agent_id").notNull(),
  sessionId: text("session_id").notNull(),
  stepId: text("step_id").notNull().unique(),
  type: text("type").notNull(),
  tsStart: integer("ts_start").notNull(),
  durationMs: integer("duration_ms").notNull(),
  tokensIn: integer("tokens_in").notNull().default(0),
  tokensOut: integer("tokens_out").notNull().default(0),
  actionHash: text("action_hash").notNull(),
  status: text("status").notNull().default("ok"),
});

export const userSettings = sqliteTable("user_settings", {
  userId: text("user_id").primaryKey(),
  webhookUrl: text("webhook_url").default(""),
  apiKey: text("api_key").default(""),
});

export const apiKeys = sqliteTable("api_keys", {
  key: text("key").primaryKey(),
  userId: text("user_id").notNull(),
});

let _db: ReturnType<typeof drizzle> | null = null;

export function resetDb() {
  _db = null;
}

export function getDb() {
  if (!_db) {
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
    }
    const sqlite = new Database(DB_PATH);
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS steps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL DEFAULT 'local',
        agent_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        step_id TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL,
        ts_start INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        tokens_in INTEGER DEFAULT 0,
        tokens_out INTEGER DEFAULT 0,
        action_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ok'
      );
      CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);
      CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        webhook_url TEXT DEFAULT '',
        api_key TEXT DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        key TEXT PRIMARY KEY,
        user_id TEXT NOT NULL
      );
    `);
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
    status: Number(r.loopCount) > 0 ? "loop" : Number(r.errorCount) > 0 ? "error" : "ok",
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
  const db = getDb();
  for (const step of batch) {
    await db
      .insert(steps)
      .values({
        userId,
        agentId: step.agent_id,
        sessionId: step.session_id,
        stepId: step.step_id,
        type: step.type,
        tsStart: step.ts_start,
        durationMs: step.duration_ms,
        tokensIn: step.tokens_in,
        tokensOut: step.tokens_out,
        actionHash: step.action_hash,
        status: step.status,
      })
      .onConflictDoUpdate({
        target: steps.stepId,
        set: {
          status: step.status,
          tokensIn: step.tokens_in,
          tokensOut: step.tokens_out,
          durationMs: step.duration_ms,
        },
      });
  }
}

export async function resolveUserFromApiKey(apiKey: string): Promise<string | null> {
  if (!apiKey) return "local";
  const db = getDb();
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.key, apiKey))
    .limit(1);
  return rows[0]?.userId ?? (apiKey === process.env.TOKTRA_API_KEY ? "local" : null);
}

export async function getUserSettings(userId: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  return rows[0] ?? { userId, webhookUrl: "", apiKey: "" };
}

export async function upsertUserSettings(
  userId: string,
  webhookUrl: string,
) {
  const db = getDb();
  await db
    .insert(userSettings)
    .values({ userId, webhookUrl })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { webhookUrl },
    });
}
