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
`;

export class TraceDb {
  private db: Database.Database;

  constructor(dbPath = TRACES_DB_PATH) {
    this.db = new Database(dbPath);
    this.db.exec(SCHEMA);
  }

  insertSteps(steps: StepEvent[]): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO steps
        (agent_id, session_id, step_id, type, ts_start, duration_ms, tokens_in, tokens_out, action_hash, status, synced_at)
      VALUES
        (@agent_id, @session_id, @step_id, @type, @ts_start, @duration_ms, @tokens_in, @tokens_out, @action_hash, @status, @synced_at)
    `);

    const insertMany = this.db.transaction((batch: StepEvent[]) => {
      for (const step of batch) {
        stmt.run({ ...step, synced_at: null });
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

  close(): void {
    this.db.close();
  }
}

export function initDb(dbPath = TRACES_DB_PATH): TraceDb {
  return new TraceDb(dbPath);
}
