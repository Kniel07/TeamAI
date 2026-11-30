"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { useConnectedApps } from "@/hooks/useConnectedApps";
import { ALL_APPS } from "@/lib/team/constants";
import { disconnectedApps } from "@/lib/team/logic";

interface AppAccessFieldProps {
  workspaceId: string;
  value: string[];
  onChange: (value: string[]) => void;
  error?: { message?: string };
  enabled: boolean;
}

/**
 * D16: per-bot app access. Lists the workspace's connected Composio toolkits plus a dynamic
 * "All connected apps" option (stored as ["*"], so newly connected apps are included
 * automatically). Selected apps that were disconnected stay visible so they can be removed.
 */
export function AppAccessField({ workspaceId, value, onChange, error, enabled }: AppAccessFieldProps) {
  const { state, retry } = useConnectedApps(workspaceId, enabled);
  const all = value.length === 1 && value[0] === ALL_APPS;
  const connected = state.status === "ready" ? state.apps : [];
  const connectedSlugs = connected.map((app) => app.slug);
  const stale = disconnectedApps(value, connectedSlugs);

  const toggleAll = (checked: boolean) => {
    // Turning "All" off keeps today's effective access; the owner then unticks what to remove.
    onChange(checked ? [ALL_APPS] : connectedSlugs);
  };

  const toggle = (slug: string, checked: boolean) => {
    const current = all ? [] : value;
    onChange(checked ? [...current.filter((key) => key !== slug), slug] : current.filter((key) => key !== slug));
  };

  return (
    <FieldSet data-invalid={Boolean(error)}>
      <FieldLegend variant="label">Apps</FieldLegend>
      <FieldDescription>
        Which connected apps this bot can use. If it needs one it doesn&apos;t have, it will ask you.
      </FieldDescription>

      <Field orientation="horizontal">
        <Checkbox id="apps-all" checked={all} onCheckedChange={toggleAll} />
        <FieldLabel htmlFor="apps-all" className="font-normal">
          All connected apps
          <span className="text-muted-foreground">(includes apps you connect later)</span>
        </FieldLabel>
      </Field>

      {state.status === "loading" && <p className="text-sm text-muted-foreground">Loading connected apps…</p>}

      {state.status === "error" && (
        <div className="flex items-center gap-2 text-sm text-destructive">
          {state.message}
          <Button type="button" size="xs" variant="outline" onClick={retry}>
            Retry
          </Button>
        </div>
      )}

      {state.status === "ready" && connected.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {state.configured
            ? "No apps are connected to this workspace yet."
            : "App connections aren't set up for this deployment yet."}
        </p>
      )}

      {(connected.length > 0 || stale.length > 0) && (
        <div className="grid grid-cols-2 gap-2">
          {connected.map((app) => {
            const id = `app-${app.slug}`;
            return (
              <Field key={app.slug} orientation="horizontal" data-disabled={all || undefined}>
                <Checkbox
                  id={id}
                  checked={all || value.includes(app.slug)}
                  disabled={all}
                  onCheckedChange={(checked) => toggle(app.slug, checked)}
                />
                <FieldLabel htmlFor={id} className="font-normal">
                  {app.name}
                </FieldLabel>
              </Field>
            );
          })}
          {stale.map((slug) => {
            const id = `app-${slug}`;
            return (
              <Field key={slug} orientation="horizontal">
                <Checkbox id={id} checked onCheckedChange={(checked) => toggle(slug, checked)} />
                <FieldLabel htmlFor={id} className="font-normal">
                  {slug}
                  <Badge variant="outline" className="text-[10px]">
                    disconnected
                  </Badge>
                </FieldLabel>
              </Field>
            );
          })}
        </div>
      )}

      <FieldError errors={[error]} />
    </FieldSet>
  );
}
