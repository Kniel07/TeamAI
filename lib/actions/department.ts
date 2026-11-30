"use server";

import { revalidatePath } from "next/cache";
import {
  DeleteDepartmentSchema,
  DepartmentSchema,
  ReorderDepartmentsSchema,
  type DeleteDepartmentInput,
  type DepartmentInput,
} from "@/lib/schemas/department";
import { createClient, getUserId } from "@/lib/supabase/server";
import type { DepartmentRow } from "@/lib/supabase/types";
import { dbFail, fail, ok, zodFail, type ActionResult } from "./result";

const OFFICE_PATH = "/w/[slug]";

/** Create (new floor goes just below the Head floor) or update a department's details. */
export async function saveDepartment(input: DepartmentInput): Promise<ActionResult<DepartmentRow>> {
  const parsed = DepartmentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const { id, workspaceId, name, tint, icon, description } = parsed.data;
  const supabase = await createClient();

  const result = id
    ? await supabase
        .from("departments")
        .update({ name, tint, icon, description })
        .eq("id", id)
        .eq("workspace_id", workspaceId)
        .select("*")
        .single()
    : await supabase.rpc("create_department", {
        p_workspace_id: workspaceId,
        p_name: name,
        p_tint: tint,
        p_icon: icon,
        p_description: description,
      });

  if (result.error || !result.data) return dbFail(result.error ?? {}, "saveDepartment");

  revalidatePath(OFFICE_PATH, "page");
  return ok(result.data as DepartmentRow);
}

/** ids = every team floor, top to bottom. */
export async function reorderDepartments(input: { workspaceId: string; ids: string[] }): Promise<ActionResult> {
  const parsed = ReorderDepartmentsSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("reorder_departments", {
    p_workspace_id: parsed.data.workspaceId,
    p_ids: parsed.data.ids,
  });
  if (error) return dbFail(error, "reorderDepartments");

  revalidatePath(OFFICE_PATH, "page");
  return ok(undefined);
}

/** Deletes a team floor; its bots are moved to another floor or deleted. */
export async function deleteDepartment(input: DeleteDepartmentInput): Promise<ActionResult> {
  const parsed = DeleteDepartmentSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_department", {
    p_department_id: parsed.data.id,
    p_bots_action: parsed.data.botsAction ?? null,
    p_target_department_id: parsed.data.botsAction === "move" ? (parsed.data.targetDepartmentId ?? null) : null,
  });
  if (error) return dbFail(error, "deleteDepartment");

  revalidatePath(OFFICE_PATH, "page");
  return ok(undefined);
}
