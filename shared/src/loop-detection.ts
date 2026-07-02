export const LOOP_WINDOW_SIZE = 20;
export const LOOP_THRESHOLD = 5;

export class LoopDetector {
  private windows = new Map<string, string[]>();

  add(sessionId: string, actionHash: string): boolean {
    const window = this.windows.get(sessionId) ?? [];
    window.push(actionHash);
    if (window.length > LOOP_WINDOW_SIZE) {
      window.shift();
    }
    this.windows.set(sessionId, window);
    return detectLoopInWindow(window);
  }

  reset(sessionId?: string): void {
    if (sessionId) {
      this.windows.delete(sessionId);
    } else {
      this.windows.clear();
    }
  }
}

export function detectLoopInWindow(
  window: string[],
  threshold = LOOP_THRESHOLD,
): boolean {
  const counts = new Map<string, number>();
  for (const hash of window) {
    const count = (counts.get(hash) ?? 0) + 1;
    counts.set(hash, count);
    if (count > threshold) {
      return true;
    }
  }
  return false;
}

export function detectLoop(
  sessionId: string,
  actionHash: string,
  windows: Map<string, string[]>,
): boolean {
  const window = windows.get(sessionId) ?? [];
  window.push(actionHash);
  if (window.length > LOOP_WINDOW_SIZE) {
    window.shift();
  }
  windows.set(sessionId, window);
  return detectLoopInWindow(window);
}
