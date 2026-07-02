import { describe, expect, it } from "vitest";
import { LoopDetector, LOOP_THRESHOLD } from "@toktra/shared";

describe("loop detection integration", () => {
  it("marks loop after threshold+1 repetitions", () => {
    const detector = new LoopDetector();
    let detected = false;

    for (let i = 0; i < LOOP_THRESHOLD + 1; i++) {
      if (detector.add("session-1", "same-hash")) {
        detected = true;
      }
    }

    expect(detected).toBe(true);
  });
});
