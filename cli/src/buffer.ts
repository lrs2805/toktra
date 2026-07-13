import type { StepEvent } from "@toktra/shared";

export type FlushHandler = (steps: StepEvent[]) => void | Promise<void>;

export class StepBuffer {
  private buffer: StepEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly flushIntervalMs: number;
  private readonly onFlush: FlushHandler;
  private flushChain: Promise<void> = Promise.resolve();
  private flushing = false;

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
      this.timer = null;
      void this.flush();
    }, this.flushIntervalMs);
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    // Single-flight: serialize all flush work
    this.flushChain = this.flushChain.then(() => this.flushOnce());
    await this.flushChain;
  }

  private async flushOnce(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      while (this.buffer.length > 0) {
        const batch = this.buffer.splice(0);
        await this.onFlush(batch);
      }
    } finally {
      this.flushing = false;
    }
  }

  get pendingCount(): number {
    return this.buffer.length;
  }
}
