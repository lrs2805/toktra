import { describe, expect, it } from "vitest";
import {
  LoopDetector,
  detectLoopInWindow,
  LOOP_THRESHOLD,
  LOOP_WINDOW_SIZE,
} from "./loop-detection.js";

describe("detectLoopInWindow", () => {
  it("returns false when hash appears at most threshold times", () => {
    const window = Array(LOOP_THRESHOLD).fill("hash-a");
    expect(detectLoopInWindow(window)).toBe(false);
  });

  it("returns true when hash appears more than threshold times", () => {
    const window = Array(LOOP_THRESHOLD + 1).fill("hash-a");
    expect(detectLoopInWindow(window)).toBe(true);
  });

  it("respects window size of 20", () => {
    const window = [
      ...Array(15).fill("other"),
      ...Array(6).fill("repeat"),
    ];
    expect(window.length).toBe(21);
    expect(detectLoopInWindow(window.slice(-LOOP_WINDOW_SIZE))).toBe(true);
  });
});

describe("LoopDetector", () => {
  it("detects loop per session independently", () => {
    const detector = new LoopDetector();
    let loopDetected = false;

    for (let i = 0; i < LOOP_THRESHOLD + 1; i++) {
      if (detector.add("session-a", "same-action")) {
        loopDetected = true;
      }
    }

    expect(loopDetected).toBe(true);
    expect(detector.add("session-b", "same-action")).toBe(false);
  });
});
