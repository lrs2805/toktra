import { describe, expect, it } from "vitest";
import { parseLine } from "../src/commands/trace.js";

describe("trace parser", () => {
  it("parses valid JSON step event", () => {
    const line = JSON.stringify({
      agent_id: "agent-1",
      session_id: "session-1",
      step_id: "step-1",
      type: "tool_call",
      ts_start: 1700000000000,
      duration_ms: 500,
      tokens_in: 100,
      tokens_out: 50,
      action_hash: "abc123",
      status: "ok",
    });

    const result = parseLine(line);
    expect(result).not.toBeNull();
    expect(result?.step_id).toBe("step-1");
  });

  it("fills agent_id from default when missing", () => {
    const line = JSON.stringify({
      session_id: "session-1",
      step_id: "step-1",
      type: "tool_call",
      ts_start: 1700000000000,
      duration_ms: 500,
      tokens_in: 100,
      tokens_out: 50,
      action_hash: "abc123",
    });

    const result = parseLine(line, "from-config");
    expect(result?.agent_id).toBe("from-config");
  });

  it("returns null for invalid JSON", () => {
    expect(parseLine("not json")).toBeNull();
  });

  it("returns null for missing required fields", () => {
    expect(parseLine(JSON.stringify({ agent_id: "a" }))).toBeNull();
  });

  it("returns null for empty lines", () => {
    expect(parseLine("")).toBeNull();
    expect(parseLine("   ")).toBeNull();
  });
});
