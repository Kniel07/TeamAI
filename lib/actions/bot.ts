"use server";

import { revalidatePath } from "next/cache";
import { BotSchema, DeleteBotSchema, type BotInput } from "@/lib/schemas/bot";
import { createClient, getUserId } from "@/lib/supabase/server";
import type { BotRow } from "@/lib/supabase/types";
import { dbFail, fail, ok, zodFail, type ActionResult } from "./result";

const OFFICE_PATH = "/w/[slug]";

/**
 * Create or update a bot. Choosing Lead on a floor that has one demotes the old Lead to
 * Worker in the same transaction (D21). For the Head, floor and rank are kept by the DB (D4).
 * This and decideAccess (build step 7) are the only writers of bots.app_keys (D16).
 */
export async function saveBot(input: BotInput): Promise<ActionResult<BotRow>> {
  const parsed = BotSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_bot", {
    p: {
      id: v.id ?? null,
      workspace_id: v.workspaceId,
      department_id: v.departmentId,
      name: v.name,
      role_title: v.roleTitle,
      rank: v.rank,
      avatar: v.avatar,
      colour: v.colour,
      instructions: v.instructions,
      app_keys: v.appKeys,
      model: v.model,
      schedule: v.schedule,
    },
  });
  if (error || !data) return dbFail(error ?? {}, "saveBot");

  revalidatePath(OFFICE_PATH, "page");
  return ok(data);
}

/** Deletes a Lead or Worker. The DB refuses to delete the Head (D4). */
export async function deleteBot(input: { id: string }): Promise<ActionResult> {
  const parsed = DeleteBotSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  if (!(await getUserId())) return fail("Sign in first.");

  const supabase = await createClient();
  const { error, count } = await supabase.from("bots").delete({ count: "exact" }).eq("id", parsed.data.id);
  if (error) return dbFail(error, "deleteBot");
  if (count === 0) return fail("Bot not found.");

  revalidatePath(OFFICE_PATH, "page");
  return ok(undefined);
}
