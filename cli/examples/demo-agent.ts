/**
 * Demo agent that emits JSON step events to stdout.
 * Pipe to toktra trace: npx tsx cli/examples/demo-agent.ts | toktra trace
 */
const sessionId = `session-${Date.now()}`;
const agentId = "demo-agent";

function emit(step: Record<string, unknown>) {
  console.log(JSON.stringify(step));
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const actions = [
    "read_file",
    "grep_search",
    "read_file",
    "grep_search",
    "read_file",
    "grep_search",
    "read_file",
    "grep_search",
    "read_file",
    "grep_search",
    "read_file",
    "grep_search",
    "write_file",
  ];

  for (let i = 0; i < actions.length; i++) {
    const ts = Date.now();
    emit({
      agent_id: agentId,
      session_id: sessionId,
      step_id: `step-${i + 1}`,
      type: i < 12 ? "tool_call" : "action",
      ts_start: ts,
      duration_ms: 200 + Math.floor(Math.random() * 300),
      tokens_in: 100 + i * 10,
      tokens_out: 50 + i * 5,
      action_hash: actions[i]!,
      status: "ok",
    });
    await sleep(100);
  }
}

main().catch(console.error);
