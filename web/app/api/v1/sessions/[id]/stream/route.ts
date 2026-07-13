import { getSessionSteps } from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";
import { sseHub } from "@/lib/sse-hub";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } },
) {
  const userId = await getAuthUserId();
  if (!userId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const sessionId = params.id;
  // Allow live subscribe even when no steps yet (first step may arrive after connect)
  const existing = await getSessionSteps(sessionId, userId);

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(data)}\n\n`),
        );
      };

      send({ type: "connected", session_id: sessionId });

      for (const step of existing) {
        send({
          type: "step",
          step: {
            agent_id: step.agentId,
            session_id: step.sessionId,
            step_id: step.stepId,
            type: step.type,
            ts_start: step.tsStart,
            duration_ms: step.durationMs,
            tokens_in: step.tokensIn,
            tokens_out: step.tokensOut,
            action_hash: step.actionHash,
            status: step.status,
          },
        });
      }

      unsubscribe = sseHub.subscribe(sessionId, (step) => {
        if (step.user_id === userId) {
          send({ type: "step", step });
        }
      });

      request.signal.addEventListener("abort", () => {
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
