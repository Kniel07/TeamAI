import "server-only";
import { Composio } from "@composio/core";
import { composioApiKey } from "@/lib/env";

/**
 * Composio integration (D16). Each workspace is one Composio user: `ws_<workspaceId>`.
 *
 * This module lists the workspace's connected toolkits for the bot dialog. The run-time
 * `appToolsFor(workspaceId, appKeys)` builder and the approval gate are added with the
 * agent runtime (build step 7) and reuse `listConnectedToolkits` + `effectiveApps`.
 */

export interface ConnectedToolkit {
  slug: string;
  name: string;
}

export interface ConnectedToolkitsResult {
  configured: boolean;
  toolkits: ConnectedToolkit[];
}

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: ConnectedToolkit[] }>();

let client: Composio | null = null;
function composio(): Composio | null {
  const apiKey = composioApiKey();
  if (!apiKey) return null;
  client ??= new Composio({ apiKey });
  return client;
}

export function composioUserId(workspaceId: string): string {
  return `ws_${workspaceId}`;
}

function titleCase(slug: string): string {
  return slug
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Active connected toolkits for a workspace, de-duplicated and sorted by name. Cached 60s. */
export async function listConnectedToolkits(workspaceId: string): Promise<ConnectedToolkitsResult> {
  const sdk = composio();
  if (!sdk) return { configured: false, toolkits: [] };

  const hit = cache.get(workspaceId);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return { configured: true, toolkits: hit.value };

  const bySlug = new Map<string, ConnectedToolkit>();
  let cursor: string | null | undefined;
  let pages = 0;

  do {
    const page = await sdk.connectedAccounts.list({
      userIds: [composioUserId(workspaceId)],
      statuses: ["ACTIVE"],
      limit: 100,
      cursor: cursor ?? undefined,
    });
    for (const account of page.items) {
      const slug = account.toolkit.slug.toLowerCase();
      if (!bySlug.has(slug)) bySlug.set(slug, { slug, name: titleCase(slug) });
    }
    cursor = page.nextCursor;
    pages += 1;
  } while (cursor && pages < 10);

  const toolkits = [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
  cache.set(workspaceId, { at: Date.now(), value: toolkits });
  return { configured: true, toolkits };
}
