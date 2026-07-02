import { NextResponse } from "next/server";
import { TraceBatchSchema } from "@toktra/shared";
import {
  insertSteps,
  resolveUserFromApiKey,
  getUserSettings,
} from "@/lib/db";
import { sseHub, sendLoopWebhook } from "@/lib/sse-hub";

export async function POST(request: Request) {
  const apiKey = request.headers.get("X-Toktra-Key") ?? "";
  const userId = await resolveUserFromApiKey(apiKey);

  if (!userId) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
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

  await insertSteps(userId, parsed.data.steps);

  const settings = await getUserSettings(userId);
  for (const step of parsed.data.steps) {
    sseHub.publish(step.session_id, { ...step, user_id: userId });
    if (step.status === "loop" && settings.webhookUrl) {
      await sendLoopWebhook(settings.webhookUrl, step);
    }
  }

  return NextResponse.json({
    ok: true,
    count: parsed.data.steps.length,
  });
}
