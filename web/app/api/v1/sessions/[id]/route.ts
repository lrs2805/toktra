import { NextResponse } from "next/server";
import { getSessionSteps } from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const userId = await getAuthUserId();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const steps = await getSessionSteps(params.id, userId);
  if (steps.length === 0) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  return NextResponse.json({
    session_id: params.id,
    steps: steps.map((s) => ({
      agent_id: s.agentId,
      session_id: s.sessionId,
      step_id: s.stepId,
      type: s.type,
      ts_start: s.tsStart,
      duration_ms: s.durationMs,
      tokens_in: s.tokensIn,
      tokens_out: s.tokensOut,
      action_hash: s.actionHash,
      status: s.status,
    })),
  });
}
