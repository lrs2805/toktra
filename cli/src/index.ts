#!/usr/bin/env node
import { Command } from "commander";
import { runInit } from "./commands/init.js";
import { runTrace } from "./commands/trace.js";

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

program.parse();
