import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

/** Puts server-side field errors (from ActionResult.fieldErrors) onto a react-hook-form form. */
export function applyFieldErrors<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, "setError" | "getValues">,
  fieldErrors: Record<string, string> | undefined,
): void {
  if (!fieldErrors) return;
  const known = new Set(Object.keys(form.getValues()));
  let focused = false;
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (!known.has(field)) continue;
    form.setError(field as Path<T>, { type: "server", message }, { shouldFocus: !focused });
    focused = true;
  }
}
