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
  const raw = JSON.parse(readFileSync(configPath, "utf-8"));
  return ToktraConfigSchema.parse(raw);
}

function parseLine(line: string): StepEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed);
    return StepEventSchema.parse(parsed);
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

  const rl = createInterface({ input: process.stdin, terminal: false });

  rl.on("line", (line) => {
    const step = parseLine(line);
    if (!step) return;

    if (!step.agent_id && config.agent_id) {
      step.agent_id = config.agent_id;
    }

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
