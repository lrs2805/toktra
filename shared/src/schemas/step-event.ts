import { z } from "zod";

export const StepStatusSchema = z.enum(["ok", "error", "loop"]);
export type StepStatus = z.infer<typeof StepStatusSchema>;

export const StepEventSchema = z.object({
  agent_id: z.string().min(1).max(256).optional(),
  session_id: z.string().min(1).max(256),
  step_id: z.string().min(1).max(256),
  type: z.string().min(1).max(128),
  ts_start: z.number().int().nonnegative(),
  duration_ms: z.number().int().nonnegative(),
  tokens_in: z.number().int().nonnegative().default(0),
  tokens_out: z.number().int().nonnegative().default(0),
  action_hash: z.string().min(1).max(512),
  status: StepStatusSchema.default("ok"),
});

export type StepEvent = z.infer<typeof StepEventSchema> & {
  agent_id: string;
};

export const MAX_TRACE_BATCH_SIZE = 500;

export const TraceBatchSchema = z.object({
  steps: z.array(StepEventSchema).min(1).max(MAX_TRACE_BATCH_SIZE),
});

export type TraceBatch = z.infer<typeof TraceBatchSchema>;
