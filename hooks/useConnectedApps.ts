"use client";

import { useCallback, useEffect, useState } from "react";

export interface ConnectedApp {
  slug: string;
  name: string;
}

type Result = { configured: boolean; apps: ConnectedApp[] } | { error: string };

type State =
  | { status: "loading" }
  | { status: "ready"; configured: boolean; apps: ConnectedApp[] }
  | { status: "error"; message: string };

/** Connected Composio toolkits for a workspace (D16). Fetched when the bot dialog opens. */
export function useConnectedApps(workspaceId: string, enabled: boolean) {
  const [attempt, setAttempt] = useState(0);
  const key = `${workspaceId}:${attempt}`;
  // Results are tagged with the request key; anything else means "loading".
  const [result, setResult] = useState<{ key: string; value: Result } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();

    fetch(`/api/composio/toolkits?workspaceId=${encodeURIComponent(workspaceId)}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Couldn't load connected apps.");
        setResult({ key, value: { configured: Boolean(body.configured), apps: body.toolkits ?? [] } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setResult({ key, value: { error: error instanceof Error ? error.message : "Couldn't load connected apps." } });
      });

    return () => controller.abort();
  }, [workspaceId, enabled, key]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  let state: State = { status: "loading" };
  if (result?.key === key) {
    state = "error" in result.value
      ? { status: "error", message: result.value.error }
      : { status: "ready", ...result.value };
  }
  return { state, retry };
}
