import type { StepEvent } from "./schemas/step-event.js";
import { isAllowedWebhookUrl } from "./schemas/config.js";

export type WebhookKind = "slack" | "discord" | "unknown";

export function detectWebhookKind(url: string): WebhookKind {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === "hooks.slack.com" || host.endsWith(".hooks.slack.com")) {
      return "slack";
    }
    if (
      host === "discord.com" ||
      host === "discordapp.com" ||
      host.endsWith(".discord.com") ||
      host.endsWith(".discordapp.com")
    ) {
      return "discord";
    }
  } catch {
    return "unknown";
  }
  return "unknown";
}

export function buildLoopWebhookPayload(step: StepEvent, kind: WebhookKind) {
  const text = [
    `Loop detected in agent \`${step.agent_id}\``,
    `Session: \`${step.session_id}\``,
    `Step: \`${step.step_id}\``,
    `Action: \`${step.action_hash}\``,
  ].join("\n");

  if (kind === "slack") {
    return {
      text: "Toktra loop detected",
      blocks: [
        {
          type: "section",
          text: { type: "mrkdwn", text: `*Toktra loop detected*\n${text}` },
        },
      ],
    };
  }

  // Discord-compatible (also works as a generic JSON fallback)
  return {
    content: "**Toktra loop detected**",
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
}

export async function sendLoopWebhook(
  webhookUrl: string,
  step: StepEvent,
): Promise<{ ok: boolean; error?: string }> {
  if (!webhookUrl) {
    return { ok: false, error: "empty webhook url" };
  }
  if (!isAllowedWebhookUrl(webhookUrl)) {
    return { ok: false, error: "webhook url not allowed" };
  }

  const kind = detectWebhookKind(webhookUrl);
  const payload = buildLoopWebhookPayload(step, kind);

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return { ok: false, error: `HTTP ${response.status}` };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}
