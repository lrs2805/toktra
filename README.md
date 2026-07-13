# Toktra — AI Agent Observability

Lightweight CLI-first observability for AI agents. Capture traces, detect loops, track token usage, and monitor agents in real time.

## Quickstart

```bash
cd toktra
pnpm install
pnpm build

# Initialize CLI config + local SQLite
pnpm --filter @toktra/cli exec node dist/index.js init

# Start dashboard
pnpm --filter @toktra/web dev

# In another terminal — run demo agent
npx tsx cli/examples/demo-agent.ts | pnpm --filter @toktra/cli exec node dist/index.js trace
```

Open [http://localhost:3000](http://localhost:3000) to view sessions.

## Architecture

```
toktra/
├── cli/          # CLI tool (Node.js + commander)
├── web/          # Next.js dashboard + API
└── shared/       # Shared Zod schemas + loop detection
```

- **CLI** writes to `~/.toktra/traces.db` (offline-first)
- **Web** stores traces in `web/data/toktra.db` via API
- **Loop detection**: sliding window of 20 actions, >5 repeats → `loop`

## CLI Commands

### `toktra init`
Creates `.toktra/config.json` and initializes `~/.toktra/traces.db`.

### `toktra trace`
Reads JSON step events from stdin (one per line):

```json
{
  "agent_id": "my-agent",
  "session_id": "session-123",
  "step_id": "step-1",
  "type": "tool_call",
  "ts_start": 1700000000000,
  "duration_ms": 500,
  "tokens_in": 100,
  "tokens_out": 50,
  "action_hash": "read_file",
  "status": "ok"
}
```

Pipe from any agent:
```bash
my-agent | toktra trace
```

## Config (`.toktra/config.json`)

```json
{
  "api_endpoint": "http://localhost:3000/api/v1/traces",
  "api_key": "dev-local-key",
  "agent_id": "my-agent",
  "webhook_url": ""
}
```

`api_key` is **required** for API upload (`X-Toktra-Key`). Create keys in the dashboard Settings page (or use `TOKTRA_API_KEY` for local mode).

Leave `api_endpoint` empty for 100% offline mode.


## API Endpoints

| Endpoint | Method | Auth |
|----------|--------|------|
| `/api/v1/traces` | POST | `X-Toktra-Key` header |
| `/api/v1/sessions` | GET | Supabase session |
| `/api/v1/sessions/:id` | GET | Supabase session |
| `/api/v1/sessions/:id/stream` | GET | SSE live tail |

## Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Enable **Email (Magic Link)** and **GitHub** auth providers
3. Run migration: `supabase/migrations/001_profiles.sql`
4. Copy env vars to `web/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
TOKTRA_API_KEY=dev-local-key
```

Without Supabase configured, the dashboard runs in **local mode** (user_id = `local`).

## Webhook Alerts

Configure a Slack or Discord webhook URL in **Settings** (dashboard) or `.toktra/config.json` (CLI). Alerts fire when a loop is detected.

## Tests

```bash
pnpm test
```

## Migration: SQLite → Postgres

The Drizzle schema in `web/lib/db.ts` is designed for easy migration to Postgres. Replace `better-sqlite3` with `@vercel/postgres` or Supabase Postgres for production deploys.
