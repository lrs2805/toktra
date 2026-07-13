import { z } from "zod";

const optionalUrl = z.union([z.string().url(), z.literal("")]).default("");

export const ToktraConfigSchema = z.object({
  api_endpoint: optionalUrl,
  api_key: z.string().default(""),
  agent_id: z.string().min(1).default("my-agent"),
  webhook_url: optionalUrl,
});

export type ToktraConfig = z.infer<typeof ToktraConfigSchema>;

export const DEFAULT_CONFIG: ToktraConfig = {
  api_endpoint: "http://localhost:3000/api/v1/traces",
  api_key: "dev-local-key",
  agent_id: "my-agent",
  webhook_url: "",
};

export const WebhookUrlSchema = z
  .union([z.string().url(), z.literal("")])
  .refine(
    (url) => url === "" || isAllowedWebhookUrl(url),
    "Webhook URL must be HTTPS Slack or Discord webhook",
  );

const ALLOWED_WEBHOOK_HOSTS = [
  "hooks.slack.com",
  "discord.com",
  "discordapp.com",
];

export function isAllowedWebhookUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_WEBHOOK_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
  } catch {
    return false;
  }
}
