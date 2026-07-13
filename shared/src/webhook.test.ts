import { describe, expect, it } from "vitest";
import {
  isAllowedWebhookUrl,
  detectWebhookKind,
  buildLoopWebhookPayload,
} from "./index.js";

describe("webhook helpers", () => {
  const step = {
    agent_id: "a",
    session_id: "s",
    step_id: "1",
    type: "action",
    ts_start: 1,
    duration_ms: 1,
    tokens_in: 0,
    tokens_out: 0,
    action_hash: "h",
    status: "loop" as const,
  };

  it("builds slack payload", () => {
    const payload = buildLoopWebhookPayload(step, "slack") as {
      blocks: unknown[];
    };
    expect(payload.blocks).toBeDefined();
  });

  it("builds discord payload", () => {
    const payload = buildLoopWebhookPayload(step, "discord") as {
      embeds: unknown[];
    };
    expect(payload.embeds).toBeDefined();
  });

  it("allowlists hosts", () => {
    expect(isAllowedWebhookUrl("https://hooks.slack.com/x")).toBe(true);
    expect(isAllowedWebhookUrl("https://evil.com")).toBe(false);
  });

  it("detects kind", () => {
    expect(detectWebhookKind("https://discordapp.com/api/webhooks/1/a")).toBe(
      "discord",
    );
  });
});
