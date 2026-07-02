import type { StepEvent } from "@toktra/shared";

export type FlushHandler = (steps: StepEvent[]) => void | Promise<void>;

export class StepBuffer {
  private buffer: StepEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly flushIntervalMs: number;
  private readonly onFlush: FlushHandler;

  constructor(onFlush: FlushHandler, flushIntervalMs = 500) {
    this.onFlush = onFlush;
    this.flushIntervalMs = flushIntervalMs;
  }

  add(step: StepEvent): void {
    this.buffer.push(step);
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.flushIntervalMs);
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.buffer.length === 0) return;

    const batch = this.buffer.splice(0);
    await this.onFlush(batch);
  }

  get pendingCount(): number {
    return this.buffer.length;
  }
}
