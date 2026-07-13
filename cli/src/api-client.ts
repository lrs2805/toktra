import type { StepEvent, ToktraConfig } from "@toktra/shared";
import { TraceBatchSchema, sendLoopWebhook } from "@toktra/shared";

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
  if (!config.api_key) {
    console.error("upload skipped: api_key missing in .toktra/config.json");
    return false;
  }
  headers["X-Toktra-Key"] = config.api_key;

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
      console.error(
        `upload failed (attempt ${attempt + 1}): HTTP ${response.status}`,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`upload failed (attempt ${attempt + 1}): ${message}`);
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
  const result = await sendLoopWebhook(webhookUrl, step);
  if (!result.ok) {
    console.error(`webhook failed: ${result.error}`);
  }
}
