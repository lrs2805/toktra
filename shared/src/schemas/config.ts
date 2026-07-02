import { z } from "zod";

export const ToktraConfigSchema = z.object({
  api_endpoint: z.string().url().optional().or(z.literal("")),
  api_key: z.string().default(""),
  agent_id: z.string().default("my-agent"),
  webhook_url: z.string().url().optional().or(z.literal("")),
});

export type ToktraConfig = z.infer<typeof ToktraConfigSchema>;

export const DEFAULT_CONFIG: ToktraConfig = {
  api_endpoint: "http://localhost:3000/api/v1/traces",
  api_key: "dev-local-key",
  agent_id: "my-agent",
  webhook_url: "",
};
