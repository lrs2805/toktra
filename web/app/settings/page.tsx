"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type ApiKeyInfo = { key_prefix: string; created_at: number };

export default function SettingsPage() {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [apiKeys, setApiKeys] = useState<ApiKeyInfo[]>([]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadSettings() {
    try {
      const r = await fetch("/api/v1/settings");
      if (!r.ok) {
        setError("Failed to load settings");
        setLoading(false);
        return;
      }
      const data = await r.json();
      setWebhookUrl(data.webhook_url ?? "");
      setApiKeys(data.api_keys ?? []);
      setLoading(false);
    } catch {
      setError("Failed to load settings");
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSettings();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const r = await fetch("/api/v1/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webhook_url: webhookUrl }),
    });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      setError(data.error ?? "Failed to save");
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleCreateKey() {
    setError("");
    setNewKey(null);
    const r = await fetch("/api/v1/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_key" }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(data.error ?? "Failed to create API key");
      return;
    }
    setNewKey(data.key);
    await loadSettings();
  }

  async function handleRevokeKeys() {
    setError("");
    setNewKey(null);
    const r = await fetch("/api/v1/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke_keys" }),
    });
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      setError(data.error ?? "Failed to revoke keys");
      return;
    }
    await loadSettings();
  }

  if (loading) {
    return <p className="text-muted-foreground">Loading settings…</p>;
  }

  return (
    <div className="max-w-lg space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          API keys and alerts for loop detection
        </p>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>API Keys</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Use as{" "}
            <code className="rounded bg-muted px-1">X-Toktra-Key</code>{" "}
            header or in{" "}
            <code className="rounded bg-muted px-1">.toktra/config.json</code>
          </p>

          {newKey && (
            <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm">
              <p className="font-medium text-green-800">New key (copy now):</p>
              <code className="mt-1 block break-all font-mono text-xs">
                {newKey}
              </code>
            </div>
          )}

          {apiKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No API keys yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {apiKeys.map((k) => (
                <li
                  key={`${k.key_prefix}-${k.created_at}`}
                  className="flex justify-between font-mono text-xs"
                >
                  <span>{k.key_prefix}…</span>
                  <span className="text-muted-foreground">
                    {new Date(k.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-2">
            <Button type="button" onClick={handleCreateKey}>
              Create API key
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleRevokeKeys}
              disabled={apiKeys.length === 0}
            >
              Revoke all
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Webhook Alerts</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label
                htmlFor="webhook"
                className="text-sm font-medium leading-none"
              >
                Webhook URL (Slack / Discord HTTPS only)
              </label>
              <input
                id="webhook"
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="mt-2 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Receives an alert when an agent loop is detected
              </p>
            </div>
            <Button type="submit">{saved ? "Saved!" : "Save"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
