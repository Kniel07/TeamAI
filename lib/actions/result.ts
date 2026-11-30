import type { z } from "zod";
import { mapDbError, type DbErrorLike } from "@/lib/supabase/errors";

/** Uniform server-action result. fieldErrors keys match the zod schema / form field names. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

/** First message per top-level field from a zod error. */
export function zodFail(error: z.ZodError): ActionResult<never> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? String(issue.path[0]) : "form";
    fieldErrors[key] ??= issue.message;
  }
  return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
}

export function dbFail(error: DbErrorLike, context: string): ActionResult<never> {
  const mapped = mapDbError(error);
  // Unexpected errors are logged with context for debugging; expected rule violations are not noise.
  if (!error.code || !["P0001", "23505", "23514"].includes(error.code)) {
    console.error(`[dotty] ${context} failed`, { code: error.code, message: error.message });
  }
  return mapped.field
    ? { ok: false, error: mapped.message, fieldErrors: { [mapped.field]: mapped.message } }
    : { ok: false, error: mapped.message };
}
