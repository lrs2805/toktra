import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { homedir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import type { StepEvent } from "@toktra/shared";

export const TOKTRA_HOME = join(homedir(), ".toktra");
export const TRACES_DB_PATH = join(TOKTRA_HOME, "traces.db");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  step_id TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  ts_start INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  tokens_in INTEGER DEFAULT 0,
  tokens_out INTEGER DEFAULT 0,
  action_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ok',
  synced_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_steps_session ON steps(session_id);
CREATE INDEX IF NOT EXISTS idx_steps_unsynced ON steps(synced_at);
`;

export class TraceDb {
  private db: Database.Database;

  constructor(dbPath = TRACES_DB_PATH) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("busy_timeout = 5000");
    this.db.exec(SCHEMA);
  }

  insertSteps(steps: StepEvent[]): void {
    const stmt = this.db.prepare(`
      INSERT INTO steps
        (agent_id, session_id, step_id, type, ts_start, duration_ms, tokens_in, tokens_out, action_hash, status, synced_at)
      VALUES
        (@agent_id, @session_id, @step_id, @type, @ts_start, @duration_ms, @tokens_in, @tokens_out, @action_hash, @status, NULL)
      ON CONFLICT(step_id) DO UPDATE SET
        agent_id = excluded.agent_id,
        session_id = excluded.session_id,
        type = excluded.type,
        ts_start = excluded.ts_start,
        duration_ms = excluded.duration_ms,
        tokens_in = excluded.tokens_in,
        tokens_out = excluded.tokens_out,
        action_hash = excluded.action_hash,
        status = excluded.status,
        synced_at = NULL
    `);

    const insertMany = this.db.transaction((batch: StepEvent[]) => {
      for (const step of batch) {
        stmt.run(step);
      }
    });

    insertMany(steps);
  }

  markSynced(stepIds: string[], syncedAt: number): void {
    const stmt = this.db.prepare(
      "UPDATE steps SET synced_at = ? WHERE step_id = ?",
    );
    const updateMany = this.db.transaction((ids: string[]) => {
      for (const id of ids) {
        stmt.run(syncedAt, id);
      }
    });
    updateMany(stepIds);
  }

  getUnsynced(limit = 500): StepEvent[] {
    const rows = this.db
      .prepare(
        `SELECT agent_id, session_id, step_id, type, ts_start, duration_ms,
                tokens_in, tokens_out, action_hash, status
         FROM steps
         WHERE synced_at IS NULL
         ORDER BY ts_start ASC
         LIMIT ?`,
      )
      .all(limit) as StepEvent[];
    return rows;
  }

  close(): void {
    this.db.close();
  }
}

export function initDb(dbPath = TRACES_DB_PATH): TraceDb {
  return new TraceDb(dbPath);
}
