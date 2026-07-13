import type { StepEvent } from "@toktra/shared";

type Listener = (step: StepEvent & { user_id: string }) => void;

class SseHub {
  private listeners = new Map<string, Set<Listener>>();

  subscribe(sessionId: string, listener: Listener): () => void {
    if (!this.listeners.has(sessionId)) {
      this.listeners.set(sessionId, new Set());
    }
    this.listeners.get(sessionId)!.add(listener);
    return () => {
      const set = this.listeners.get(sessionId);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) {
        this.listeners.delete(sessionId);
      }
    };
  }

  publish(sessionId: string, step: StepEvent & { user_id: string }) {
    const set = this.listeners.get(sessionId);
    if (!set) return;
    for (const listener of set) {
      listener(step);
    }
  }
}

export const sseHub = new SseHub();

export { sendLoopWebhook } from "@toktra/shared";
