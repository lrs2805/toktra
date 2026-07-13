import { NextResponse } from "next/server";
import { WebhookUrlSchema } from "@toktra/shared";
import {
  getUserSettings,
  upsertUserSettings,
  listApiKeys,
  createApiKey,
  revokeApiKeys,
} from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getUserSettings(userId);
  const keys = await listApiKeys(userId);

  return NextResponse.json({
    webhook_url: settings.webhookUrl ?? "",
    api_keys: keys,
  });
}

export async function PUT(request: Request) {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const webhookUrl =
    typeof body === "object" && body && "webhook_url" in body
      ? String((body as { webhook_url?: unknown }).webhook_url ?? "")
      : "";

  const parsed = WebhookUrlSchema.safeParse(webhookUrl);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Invalid webhook URL. Use an HTTPS Slack or Discord webhook URL.",
      },
      { status: 400 },
    );
  }

  await upsertUserSettings(userId, parsed.data);
  return NextResponse.json({ ok: true, webhook_url: parsed.data });
}

export async function POST(request: Request) {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let action = "create_key";
  try {
    const body = await request.json();
    if (body?.action) action = String(body.action);
  } catch {
    // default create_key
  }

  if (action === "revoke_keys") {
    const count = await revokeApiKeys(userId);
    return NextResponse.json({ ok: true, revoked: count });
  }

  if (action === "create_key") {
    const created = await createApiKey(userId);
    return NextResponse.json({
      ok: true,
      key: created.key,
      key_prefix: created.key_prefix,
      message: "Store this key now — it will not be shown again.",
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
