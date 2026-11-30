import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { BotRow, DepartmentRow, WorkspaceRow } from "@/lib/supabase/types";

export interface WorkspaceSnapshot {
  workspace: WorkspaceRow;
  departments: DepartmentRow[];
  bots: BotRow[];
}

/** The signed-in user's workspaces, oldest first (RLS limits rows to the owner). */
export const getMyWorkspaces = cache(async (): Promise<WorkspaceRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("workspaces").select("*").order("created_at");
  if (error) throw new Error(`Could not load workspaces: ${error.message}`);
  return data ?? [];
});

/** Workspace + floors + bots for the office page, or null if not found / not owned. */
export const getWorkspaceSnapshot = cache(async (slug: string): Promise<WorkspaceSnapshot | null> => {
  const supabase = await createClient();

  const { data: workspace, error } = await supabase.from("workspaces").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Could not load workspace: ${error.message}`);
  if (!workspace) return null;

  const [departments, bots] = await Promise.all([
    supabase.from("departments").select("*").eq("workspace_id", workspace.id).order("position"),
    supabase.from("bots").select("*").eq("workspace_id", workspace.id).order("created_at"),
  ]);
  if (departments.error) throw new Error(`Could not load floors: ${departments.error.message}`);
  if (bots.error) throw new Error(`Could not load bots: ${bots.error.message}`);

  return { workspace, departments: departments.data ?? [], bots: bots.data ?? [] };
});
