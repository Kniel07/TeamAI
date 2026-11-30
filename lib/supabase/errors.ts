/**
 * Maps Postgres / PostgREST errors to user-facing copy and, where possible, a form field.
 * Our SQL raises P0001 with a machine-readable HINT (supabase/migrations/0002, 0003).
 */

export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
  hint?: string | null;
  details?: string | null;
}

export interface MappedError {
  message: string;
  field?: string;
}

const HINT_FIELDS: Record<string, string> = {
  invalid_move_target: "targetDepartmentId",
  bots_action_required: "botsAction",
  head_floor_only: "departmentId",
  lobby_has_no_bots: "departmentId",
  head_protected: "rank",
};

export function mapDbError(error: DbErrorLike | null | undefined, fallback = "Something went wrong. Please try again."): MappedError {
  if (!error) return { message: fallback };

  if (error.code === "P0001" && error.message) {
    const field = error.hint ? HINT_FIELDS[error.hint] : undefined;
    return { message: error.message, field };
  }

  if (error.code === "23505") {
    const text = `${error.message ?? ""} ${error.details ?? ""}`;
    if (text.includes("departments_name_unique_idx")) {
      return { message: "A department with this name already exists.", field: "name" };
    }
    if (text.includes("bots_one_lead_idx")) {
      return { message: "This floor already has a Lead.", field: "rank" };
    }
    if (text.includes("bots_one_head_idx")) {
      return { message: "There is already a Head.", field: "rank" };
    }
    return { message: "That already exists." };
  }

  if (error.code === "23514") {
    if ((error.message ?? "").includes("app_keys")) {
      return { message: "That app selection isn't valid.", field: "appKeys" };
    }
    return { message: "Some values aren't valid." };
  }

  if (error.code === "42501" || error.code === "PGRST301") {
    return { message: "You don't have access to that." };
  }

  return { message: fallback };
}
