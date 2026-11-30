"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconPicker } from "@/components/team/pickers";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { createWorkspace } from "@/lib/actions/workspace";
import { applyFieldErrors } from "@/lib/forms";
import { WorkspaceSchema, type WorkspaceInput } from "@/lib/schemas/workspace";
import { LIMITS } from "@/lib/team/constants";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<WorkspaceInput>({
    resolver: zodResolver(WorkspaceSchema),
    mode: "onTouched",
    defaultValues: { name: "", icon: "building" },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await createWorkspace(values);
      if (!result.ok) {
        setFormError(result.error);
        applyFieldErrors(form, result.fieldErrors);
        return;
      }
      router.push(`/w/${result.data.slug}`);
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <FieldGroup>
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
              <Input
                {...field}
                id="workspace-name"
                placeholder="Acme HQ"
                maxLength={LIMITS.workspaceName}
                autoFocus
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>Your building. Each department becomes a floor.</FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="icon"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel id="workspace-icon-label">Icon</FieldLabel>
              <IconPicker
                id="workspace-icon"
                aria-labelledby="workspace-icon-label"
                value={field.value}
                onChange={field.onChange}
                invalid={fieldState.invalid}
              />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
      </FieldGroup>

      {formError && (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Building your office…" : "Create building"}
      </Button>
    </form>
  );
}
