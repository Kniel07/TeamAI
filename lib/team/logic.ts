import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { ALL_APPS } from "./constants";

/** Floors in display order: Head floor first, lobby last (positions descending). */
export function floorsTopDown<T extends Pick<DepartmentRow, "position">>(floors: readonly T[]): T[] {
  return [...floors].sort((a, b) => b.position - a.position);
}

/** Team floors only (excludes Head floor and lobby), top to bottom. */
export function teamFloorsTopDown<T extends Pick<DepartmentRow, "position" | "kind">>(floors: readonly T[]): T[] {
  return floorsTopDown(floors.filter((floor) => floor.kind === "team"));
}

/** Bots on a floor: Head/Lead first, then Workers alphabetically. */
export function botsOnFloor<T extends Pick<BotRow, "department_id" | "rank" | "name">>(
  bots: readonly T[],
  departmentId: string,
): T[] {
  const order = { head: 0, lead: 1, worker: 2 } as const;
  return bots
    .filter((bot) => bot.department_id === departmentId)
    .sort((a, b) => order[a.rank] - order[b.rank] || a.name.localeCompare(b.name));
}

/**
 * The Lead that would be demoted if `botId` were saved as Lead on `departmentId` (D21).
 * Returns null when the floor has no Lead or the bot already is that Lead.
 */
export function leadToReplace<T extends Pick<BotRow, "id" | "department_id" | "rank">>(
  bots: readonly T[],
  departmentId: string,
  botId: string | undefined,
): T | null {
  return bots.find((bot) => bot.department_id === departmentId && bot.rank === "lead" && bot.id !== botId) ?? null;
}

/** Moves the item at `index` by `delta` (-1 up, +1 down) in a top-to-bottom list. */
export function moveInList<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** D16: the apps a bot can actually use = selection ∩ connected ("*" = everything connected). */
export function effectiveApps(appKeys: readonly string[], connected: readonly string[]): string[] {
  if (appKeys.length === 1 && appKeys[0] === ALL_APPS) return [...connected];
  const connectedSet = new Set(connected);
  return appKeys.filter((key) => connectedSet.has(key));
}

/** D16: selected apps that are no longer connected (shown as "disconnected" in the dialog). */
export function disconnectedApps(appKeys: readonly string[], connected: readonly string[]): string[] {
  if (appKeys.includes(ALL_APPS)) return [];
  const connectedSet = new Set(connected);
  return appKeys.filter((key) => !connectedSet.has(key));
}
