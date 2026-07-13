import Link from "next/link";
import { listSessions } from "@/lib/db";
import { getAuthUserId } from "@/lib/supabase/server";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDuration, formatTimestamp, formatTokens } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const userId = await getAuthUserId();
  if (!userId) {
    return (
      <p className="text-muted-foreground">
        Sign in required.{" "}
        <Link href="/login" className="underline">
          Go to login
        </Link>
      </p>
    );
  }
  const sessions = await listSessions(userId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Agent Sessions</h1>
        <p className="text-muted-foreground">
          Monitor agent traces, token usage, and loop detection
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sessions ({sessions.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center">
              No sessions yet. Run{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-sm">
                toktra trace
              </code>{" "}
              to start collecting traces.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Agent</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Tokens In</TableHead>
                  <TableHead>Tokens Out</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Steps</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.session_id}>
                    <TableCell className="font-medium">{s.agent_id}</TableCell>
                    <TableCell>
                      <Link
                        href={`/sessions/${s.session_id}`}
                        className="text-blue-600 hover:underline font-mono text-xs"
                      >
                        {s.session_id.slice(0, 20)}…
                      </Link>
                    </TableCell>
                    <TableCell>{formatTokens(s.tokens_in)}</TableCell>
                    <TableCell>{formatTokens(s.tokens_out)}</TableCell>
                    <TableCell>{formatDuration(s.duration_ms)}</TableCell>
                    <TableCell>{s.step_count}</TableCell>
                    <TableCell>
                      <StatusBadge status={s.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {formatTimestamp(s.ts_start)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
