import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { StepBuffer } from "../src/buffer.js";
import type { StepEvent } from "@toktra/shared";

function makeStep(id: string): StepEvent {
  return {
    agent_id: "a",
    session_id: "s",
    step_id: id,
    type: "action",
    ts_start: Date.now(),
    duration_ms: 100,
    tokens_in: 10,
    tokens_out: 5,
    action_hash: "h1",
    status: "ok",
  };
}

describe("StepBuffer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("flushes after 500ms", async () => {
    const onFlush = vi.fn().mockResolvedValue(undefined);
    const buffer = new StepBuffer(onFlush, 500);

    buffer.add(makeStep("1"));

    expect(onFlush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    await vi.runAllTimersAsync();
    expect(onFlush).toHaveBeenCalledOnce();
  });

  it("flushes immediately when flush() is called", async () => {
    const onFlush = vi.fn().mockResolvedValue(undefined);
    const buffer = new StepBuffer(onFlush, 500);

    buffer.add(makeStep("1"));
    await buffer.flush();
    expect(onFlush).toHaveBeenCalledOnce();
  });

  it("serializes concurrent flushes (single-flight)", async () => {
    const order: string[] = [];
    let resolveFirst!: () => void;
    const firstGate = new Promise<void>((r) => {
      resolveFirst = r;
    });

    const onFlush = vi.fn(async (steps: StepEvent[]) => {
      order.push(`start:${steps.map((s) => s.step_id).join(",")}`);
      if (steps[0]?.step_id === "1") {
        await firstGate;
      }
      order.push(`end:${steps.map((s) => s.step_id).join(",")}`);
    });

    const buffer = new StepBuffer(onFlush, 500);
    buffer.add(makeStep("1"));
    const flush1 = buffer.flush();

    // Allow microtask to start flush1
    await Promise.resolve();
    buffer.add(makeStep("2"));
    const flush2 = buffer.flush();

    resolveFirst();
    await Promise.all([flush1, flush2]);

    expect(onFlush).toHaveBeenCalledTimes(2);
    expect(order).toEqual(["start:1", "end:1", "start:2", "end:2"]);
  });
});
