import { describe, expect, it } from "vitest";
import {
  TraceBatchSchema,
  MAX_TRACE_BATCH_SIZE,
  isAllowedWebhookUrl,
  detectWebhookKind,
  WebhookUrlSchema,
} from "@toktra/shared";

describe("TraceBatchSchema", () => {
  it("validates a batch of steps", () => {
    const result = TraceBatchSchema.safeParse({
      steps: [
        {
          agent_id: "a",
          session_id: "s",
          step_id: "1",
          type: "action",
          ts_start: Date.now(),
          duration_ms: 100,
          tokens_in: 10,
          tokens_out: 5,
          action_hash: "hash",
          status: "ok",
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects empty batch", () => {
    const result = TraceBatchSchema.safeParse({ steps: [] });
    expect(result.success).toBe(false);
  });

  it("rejects oversized batch", () => {
    const steps = Array.from({ length: MAX_TRACE_BATCH_SIZE + 1 }, (_, i) => ({
      session_id: "s",
      step_id: String(i),
      type: "action",
      ts_start: Date.now(),
      duration_ms: 1,
      action_hash: "h",
      status: "ok" as const,
    }));
    expect(TraceBatchSchema.safeParse({ steps }).success).toBe(false);
  });
});

describe("webhook URL allowlist", () => {
  it("allows Slack and Discord HTTPS URLs", () => {
    expect(
      isAllowedWebhookUrl("https://hooks.slack.com/services/T/B/xxx"),
    ).toBe(true);
    expect(
      isAllowedWebhookUrl(
        "https://discord.com/api/webhooks/123/abc",
      ),
    ).toBe(true);
  });

  it("rejects private or non-allowlisted hosts", () => {
    expect(isAllowedWebhookUrl("https://example.com/hook")).toBe(false);
    expect(isAllowedWebhookUrl("http://hooks.slack.com/services/T/B/x")).toBe(
      false,
    );
    expect(isAllowedWebhookUrl("https://169.254.169.254/latest")).toBe(false);
  });

  it("detects webhook kind", () => {
    expect(detectWebhookKind("https://hooks.slack.com/services/T/B/x")).toBe(
      "slack",
    );
    expect(detectWebhookKind("https://discord.com/api/webhooks/1/a")).toBe(
      "discord",
    );
  });

  it("WebhookUrlSchema accepts empty string", () => {
    expect(WebhookUrlSchema.safeParse("").success).toBe(true);
  });
});
