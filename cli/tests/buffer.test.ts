import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { StepBuffer } from "../src/buffer.js";

describe("StepBuffer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("flushes after 500ms", async () => {
    const onFlush = vi.fn();
    const buffer = new StepBuffer(onFlush, 500);

    buffer.add({
      agent_id: "a",
      session_id: "s",
      step_id: "1",
      type: "action",
      ts_start: Date.now(),
      duration_ms: 100,
      tokens_in: 10,
      tokens_out: 5,
      action_hash: "h1",
      status: "ok",
    });

    expect(onFlush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    await Promise.resolve();
    expect(onFlush).toHaveBeenCalledOnce();
  });

  it("flushes immediately when flush() is called", async () => {
    const onFlush = vi.fn();
    const buffer = new StepBuffer(onFlush, 500);

    buffer.add({
      agent_id: "a",
      session_id: "s",
      step_id: "1",
      type: "action",
      ts_start: Date.now(),
      duration_ms: 100,
      tokens_in: 10,
      tokens_out: 5,
      action_hash: "h1",
      status: "ok",
    });

    await buffer.flush();
    expect(onFlush).toHaveBeenCalledOnce();
  });
});
