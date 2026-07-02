import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("web db", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `toktra-test-${Date.now()}`);
    mkdirSync(join(testDir, "data"), { recursive: true });
    process.env.TOKTRA_DB_PATH = join(testDir, "data", "toktra.db");

    const { resetDb } = await import("../lib/db");
    resetDb();
  });

  afterEach(() => {
    if (testDir && existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
    delete process.env.TOKTRA_DB_PATH;
  });

  it("inserts and lists sessions", async () => {
    const { insertSteps, listSessions } = await import("../lib/db");

    await insertSteps("local", [
      {
        agent_id: "agent-1",
        session_id: "session-1",
        step_id: "step-1",
        type: "tool_call",
        ts_start: 1000,
        duration_ms: 500,
        tokens_in: 100,
        tokens_out: 50,
        action_hash: "read_file",
        status: "ok",
      },
      {
        agent_id: "agent-1",
        session_id: "session-1",
        step_id: "step-2",
        type: "tool_call",
        ts_start: 2000,
        duration_ms: 300,
        tokens_in: 80,
        tokens_out: 40,
        action_hash: "read_file",
        status: "loop",
      },
    ]);

    const sessions = await listSessions("local");
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.session_id).toBe("session-1");
    expect(sessions[0]?.tokens_in).toBe(180);
    expect(sessions[0]?.status).toBe("loop");
  });
});
