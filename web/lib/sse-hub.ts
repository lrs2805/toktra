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
      this.listeners.get(sessionId)?.delete(listener);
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

export async function sendLoopWebhook(
  webhookUrl: string,
  step: StepEvent,
): Promise<void> {
  if (!webhookUrl) return;

  const payload = {
    content: `🔄 **Toktra loop detected**`,
    embeds: [
      {
        title: "Agent loop detected",
        color: 0xff4444,
        fields: [
          { name: "Agent", value: step.agent_id, inline: true },
          { name: "Session", value: step.session_id, inline: true },
          { name: "Action", value: step.action_hash, inline: true },
        ],
      },
    ],
  };

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // silent
  }
}
