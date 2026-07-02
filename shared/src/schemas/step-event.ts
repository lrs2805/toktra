import { z } from "zod";

export const StepStatusSchema = z.enum(["ok", "error", "loop"]);
export type StepStatus = z.infer<typeof StepStatusSchema>;

export const StepEventSchema = z.object({
  agent_id: z.string().min(1),
  session_id: z.string().min(1),
  step_id: z.string().min(1),
  type: z.string().min(1),
  ts_start: z.number().int().nonnegative(),
  duration_ms: z.number().int().nonnegative(),
  tokens_in: z.number().int().nonnegative().default(0),
  tokens_out: z.number().int().nonnegative().default(0),
  action_hash: z.string().min(1),
  status: StepStatusSchema.default("ok"),
});

export type StepEvent = z.infer<typeof StepEventSchema>;

export const TraceBatchSchema = z.object({
  steps: z.array(StepEventSchema).min(1),
});

export type TraceBatch = z.infer<typeof TraceBatchSchema>;
