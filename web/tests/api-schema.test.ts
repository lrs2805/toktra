import { describe, expect, it } from "vitest";
import { TraceBatchSchema } from "@toktra/shared";

describe("TraceBatchSchema", () => {
  it("validates a batch of steps", () => {
    const result = TraceBatchSchema.safeParse({
      steps: [
        {
          agent_id: "a",
          session_id: "s",
          step_id: "1",
          type: "action",
          ts_start: Date.now(),
          duration_ms: 100,
          tokens_in: 10,
          tokens_out: 5,
          action_hash: "hash",
          status: "ok",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty batch", () => {
    const result = TraceBatchSchema.safeParse({ steps: [] });
    expect(result.success).toBe(false);
  });
});
