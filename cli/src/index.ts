#!/usr/bin/env node
import { Command } from "commander";
import { runInit } from "./commands/init.js";
import { runTrace } from "./commands/trace.js";

async function main() {
  const program = new Command();

  program
    .name("toktra")
    .description("Toktra — AI agent observability CLI")
    .version("0.1.0");

  program
    .command("init")
    .description("Create .toktra/config.json and initialize local SQLite")
    .action(() => {
      runInit();
    });

  program
    .command("trace")
    .description("Read JSON step events from stdin and trace them")
    .action(async () => {
      await runTrace();
    });

  await program.parseAsync(process.argv);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
