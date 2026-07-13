"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { formatDuration, formatTimestamp, formatTokens } from "@/lib/utils";
import type { StepEvent } from "@toktra/shared";

export default function SessionDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const [steps, setSteps] = useState<StepEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/v1/sessions/${params.id}`)
      .then(async (r) => {
        if (r.status === 401) {
          setError("Unauthorized — please sign in.");
          setLoading(false);
          return;
        }
        if (r.status === 404) {
          // Empty session is OK for live tail — start with no steps
          setSteps([]);
          setLoading(false);
          return;
        }
        if (!r.ok) {
          setError("Failed to load session");
          setLoading(false);
          return;
        }
        const data = await r.json();
        setSteps(data.steps ?? []);
        setLoading(false);
      })
      .catch(() => {
        setError("Failed to load session");
        setLoading(false);
      });
  }, [params.id]);

  useEffect(() => {
    const es = new EventSource(`/api/v1/sessions/${params.id}/stream`);

    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);

    es.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "step") {
        setSteps((prev) => {
          const exists = prev.some((s) => s.step_id === data.step.step_id);
          if (exists) {
            return prev.map((s) =>
              s.step_id === data.step.step_id ? data.step : s,
            );
          }
          return [...prev, data.step];
        });
      }
    };

    return () => es.close();
  }, [params.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [steps.length]);

  const totalTokensIn = steps.reduce((a, s) => a + s.tokens_in, 0);
  const totalTokensOut = steps.reduce((a, s) => a + s.tokens_out, 0);
  const hasLoop = steps.some((s) => s.status === "loop");

  if (loading) {
    return <p className="text-muted-foreground">Loading session…</p>;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/">← Back</Link>
        </Button>
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">← Back</Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight mt-2">
            Session Trace
          </h1>
          <p className="font-mono text-sm text-muted-foreground">{params.id}</p>
        </div>
        <div className="flex items-center gap-2">
          {live && (
            <span className="flex items-center gap-1.5 text-xs text-green-600">
              <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              Live
            </span>
          )}
          {hasLoop && <StatusBadge status="loop" />}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Steps
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{steps.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Tokens In / Out
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatTokens(totalTokensIn)} / {formatTokens(totalTokensOut)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Loops
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-destructive">
              {steps.filter((s) => s.status === "loop").length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Trace Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[500px]">
            <div className="space-y-2 pr-4">
              {steps.map((step, i) => (
                <div
                  key={step.step_id}
                  className={`flex items-start gap-4 rounded-lg border p-3 ${
                    step.status === "loop"
                      ? "border-destructive bg-destructive/5"
                      : ""
                  }`}
                >
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{step.type}</span>
                      <StatusBadge status={step.status} />
                      <span className="text-xs text-muted-foreground font-mono">
                        {step.action_hash}
                      </span>
                    </div>
                    <div className="mt-1 flex gap-4 text-xs text-muted-foreground">
                      <span>{formatTimestamp(step.ts_start)}</span>
                      <span>{formatDuration(step.duration_ms)}</span>
                      <span>
                        ↑{formatTokens(step.tokens_in)} ↓
                        {formatTokens(step.tokens_out)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}
