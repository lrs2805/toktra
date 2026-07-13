import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("web db auth and tenancy", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `toktra-test-${Date.now()}-${Math.random()}`);
    mkdirSync(join(testDir, "data"), { recursive: true });
    process.env.TOKTRA_DB_PATH = join(testDir, "data", "toktra.db");
    delete process.env.TOKTRA_API_KEY;

    const { resetDb } = await import("../lib/db");
    resetDb();
  });

  afterEach(async () => {
    const { resetDb } = await import("../lib/db");
    resetDb();
    if (testDir && existsSync(testDir)) {
      rmSync(testDir, { recursive: true, force: true });
    }
    delete process.env.TOKTRA_DB_PATH;
    delete process.env.TOKTRA_API_KEY;
  });

  it("rejects empty API key", async () => {
    const { resolveUserFromApiKey } = await import("../lib/db");
    expect(await resolveUserFromApiKey("")).toBeNull();
  });

  it("rejects unknown API key", async () => {
    const { resolveUserFromApiKey } = await import("../lib/db");
    expect(await resolveUserFromApiKey("nope")).toBeNull();
  });

  it("resolves minted API key to user", async () => {
    const { createApiKey, resolveUserFromApiKey } = await import("../lib/db");
    const { key } = await createApiKey("user-abc");
    expect(await resolveUserFromApiKey(key)).toBe("user-abc");
  });

  it("isolates steps by user_id (same step_id ok for different users)", async () => {
    const { insertSteps, getSessionSteps, upsertApiKeyForUser } =
      await import("../lib/db");

    await upsertApiKeyForUser("user-a", "key-a");
    await upsertApiKeyForUser("user-b", "key-b");

    const step = {
      agent_id: "agent-1",
      session_id: "session-1",
      step_id: "shared-step-id",
      type: "tool_call",
      ts_start: 1000,
      duration_ms: 500,
      tokens_in: 100,
      tokens_out: 50,
      action_hash: "read_file",
      status: "ok",
    };

    await insertSteps("user-a", [step]);
    await insertSteps("user-b", [{ ...step, tokens_in: 999 }]);

    const aSteps = await getSessionSteps("session-1", "user-a");
    const bSteps = await getSessionSteps("session-1", "user-b");

    expect(aSteps).toHaveLength(1);
    expect(bSteps).toHaveLength(1);
    expect(aSteps[0]?.tokensIn).toBe(100);
    expect(bSteps[0]?.tokensIn).toBe(999);
  });

  it("lists sessions with loop status", async () => {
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
    expect(sessions[0]?.tokens_in).toBe(180);
    expect(sessions[0]?.status).toBe("loop");
  });

  it("maps TOKTRA_API_KEY env to local user", async () => {
    process.env.TOKTRA_API_KEY = "dev-local-key";
    const { resetDb, resolveUserFromApiKey } = await import("../lib/db");
    resetDb();
    expect(await resolveUserFromApiKey("dev-local-key")).toBe("local");
  });
});
