import { NextResponse } from "next/server";
import { getUserSettings, upsertUserSettings } from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getUserSettings(userId);
  return NextResponse.json({
    webhook_url: settings.webhookUrl ?? "",
  });
}

export async function PUT(request: Request) {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const webhookUrl = body.webhook_url ?? "";
  await upsertUserSettings(userId, webhookUrl);

  return NextResponse.json({ ok: true, webhook_url: webhookUrl });
}
