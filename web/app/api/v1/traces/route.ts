import { NextResponse } from "next/server";
import { TraceBatchSchema, sendLoopWebhook } from "@toktra/shared";
import {
  insertSteps,
  resolveUserFromApiKey,
  getUserSettings,
} from "@/lib/db";
import { sseHub } from "@/lib/sse-hub";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const apiKey = request.headers.get("X-Toktra-Key") ?? "";
  const userId = await resolveUserFromApiKey(apiKey);

  if (!userId) {
    return NextResponse.json(
      { error: "Missing or invalid API key. Set X-Toktra-Key header." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = TraceBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const steps = parsed.data.steps.map((step) => ({
    ...step,
    agent_id: step.agent_id ?? "unknown",
  }));

  await insertSteps(userId, steps);

  const settings = await getUserSettings(userId);
  const alerted = new Set<string>();

  // Fire-and-forget side effects so ingest latency stays low
  void Promise.all(
    steps.map(async (step) => {
      sseHub.publish(step.session_id, { ...step, user_id: userId });
      if (step.status === "loop" && settings.webhookUrl) {
        const key = `${step.session_id}:${step.action_hash}`;
        if (alerted.has(key)) return;
        alerted.add(key);
        const result = await sendLoopWebhook(settings.webhookUrl, step);
        if (!result.ok) {
          console.error(`Webhook failed: ${result.error}`);
        }
      }
    }),
  );

  return NextResponse.json({
    ok: true,
    count: steps.length,
  });
}
