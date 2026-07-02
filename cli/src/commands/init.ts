import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CONFIG, ToktraConfigSchema } from "@toktra/shared";
import { initDb, TOKTRA_HOME } from "../db.js";

export function runInit(cwd = process.cwd()): void {
  const configDir = join(cwd, ".toktra");
  const configPath = join(configDir, "config.json");

  if (existsSync(configPath)) {
    console.log(`Config already exists at ${configPath}`);
  } else {
    mkdirSync(configDir, { recursive: true });
    const config = ToktraConfigSchema.parse(DEFAULT_CONFIG);
    writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
    console.log(`Created ${configPath}`);
  }

  mkdirSync(TOKTRA_HOME, { recursive: true });
  initDb();
  console.log(`Initialized SQLite at ${TOKTRA_HOME}/traces.db`);
}
