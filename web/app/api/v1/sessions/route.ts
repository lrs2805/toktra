import { NextResponse } from "next/server";
import { listSessions } from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sessions = await listSessions(userId);
  return NextResponse.json({ sessions });
}
