import type { StepEvent, ToktraConfig } from "@toktra/shared";
import { TraceBatchSchema } from "@toktra/shared";

export async function uploadBatch(
  steps: StepEvent[],
  config: ToktraConfig,
): Promise<boolean> {
  if (!config.api_endpoint) {
    return false;
  }

  const body = TraceBatchSchema.parse({ steps });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.api_key) {
    headers["X-Toktra-Key"] = config.api_key;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(config.api_endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      if (response.ok) {
        return true;
      }
    } catch {
      // silent failure — data already in local SQLite
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  return false;
}

export async function sendWebhookAlert(
  webhookUrl: string,
  step: StepEvent,
): Promise<void> {
  if (!webhookUrl) return;

  const payload = {
    text: `🔄 Toktra loop detected`,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: [
            `*Loop detected* in agent \`${step.agent_id}\``,
            `Session: \`${step.session_id}\``,
            `Step: \`${step.step_id}\``,
            `Action hash: \`${step.action_hash}\``,
          ].join("\n"),
        },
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
    // silent failure
  }
}
