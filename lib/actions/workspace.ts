"use server";

import { WorkspaceSchema, type WorkspaceInput } from "@/lib/schemas/workspace";
import { createClient, getUserId } from "@/lib/supabase/server";
import { STARTER_TEAM } from "@/lib/team/starters";
import { dbFail, fail, ok, zodFail, type ActionResult } from "./result";

/** Creates the building with its floors, the Head and the starter team in one transaction (D4, D6). */
export async function createWorkspace(input: WorkspaceInput): Promise<ActionResult<{ slug: string }>> {
  const parsed = WorkspaceSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace", {
    p_name: parsed.data.name,
    p_icon: parsed.data.icon,
    p_team: STARTER_TEAM,
  });
  if (error || !data) return dbFail(error ?? {}, "createWorkspace");

  return ok({ slug: data.slug });
}
