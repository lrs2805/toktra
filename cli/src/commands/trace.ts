import { createInterface } from "node:readline";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  LoopDetector,
  StepEventSchema,
  ToktraConfigSchema,
  type StepEvent,
  type ToktraConfig,
} from "@toktra/shared";
import { initDb } from "../db.js";
import { StepBuffer } from "../buffer.js";
import { uploadBatch, sendWebhookAlert } from "../api-client.js";

function loadConfig(cwd = process.cwd()): ToktraConfig {
  const configPath = join(cwd, ".toktra", "config.json");
  if (!existsSync(configPath)) {
    return ToktraConfigSchema.parse({});
  }
  try {
    const raw = JSON.parse(readFileSync(configPath, "utf-8"));
    return ToktraConfigSchema.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid config at ${configPath}: ${message}`);
  }
}

export function parseLine(
  line: string,
  defaultAgentId?: string,
): StepEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  try {
    const raw = JSON.parse(trimmed) as Record<string, unknown>;
    if (!raw.agent_id && defaultAgentId) {
      raw.agent_id = defaultAgentId;
    }
    const parsed = StepEventSchema.parse(raw);
    return {
      ...parsed,
      agent_id: parsed.agent_id ?? defaultAgentId ?? "unknown",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Invalid step event: ${message}`);
    return null;
  }
}

export async function runTrace(cwd = process.cwd()): Promise<void> {
  const config = loadConfig(cwd);
  const db = initDb();
  const loopDetector = new LoopDetector();
  const alertedLoops = new Set<string>();

  const buffer = new StepBuffer(async (steps) => {
    db.insertSteps(steps);

    const synced = await uploadBatch(steps, config);
    if (synced) {
      db.markSynced(
        steps.map((s) => s.step_id),
        Date.now(),
      );
    }

    for (const step of steps) {
      if (step.status === "loop" && config.webhook_url) {
        const key = `${step.session_id}:${step.action_hash}`;
        if (!alertedLoops.has(key)) {
          alertedLoops.add(key);
          await sendWebhookAlert(config.webhook_url, step);
        }
      }
    }
  });

  // Replay unsynced steps from previous runs
  if (config.api_endpoint && config.api_key) {
    const pending = db.getUnsynced();
    if (pending.length > 0) {
      console.error(`Replaying ${pending.length} unsynced step(s)…`);
      const synced = await uploadBatch(pending, config);
      if (synced) {
        db.markSynced(
          pending.map((s) => s.step_id),
          Date.now(),
        );
      }
    }
  }

  const rl = createInterface({ input: process.stdin, terminal: false });

  const onSignal = () => {
    rl.close();
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  rl.on("line", (line) => {
    const step = parseLine(line, config.agent_id);
    if (!step) return;

    const isLoop = loopDetector.add(step.session_id, step.action_hash);
    if (isLoop) {
      step.status = "loop";
    }

    buffer.add(step);
  });

  await new Promise<void>((resolve) => {
    rl.on("close", () => resolve());
  });

  await buffer.flush();
  db.close();
}
