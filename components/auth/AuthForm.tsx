"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { signIn, signUp } from "@/lib/actions/auth";
import { applyFieldErrors } from "@/lib/forms";
import { AuthSchema, type AuthInput } from "@/lib/schemas/auth";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  const form = useForm<AuthInput>({
    resolver: zodResolver(AuthSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      if (mode === "login") {
        const result = await signIn(values);
        if (!result.ok) {
          setFormError(result.error);
          applyFieldErrors(form, result.fieldErrors);
        }
        return;
      }
      const result = await signUp(values);
      if (!result.ok) {
        setFormError(result.error);
        applyFieldErrors(form, result.fieldErrors);
      } else if (result.data.needsConfirmation) {
        setConfirmSent(true);
      }
    });
  });

  if (confirmSent) {
    return (
      <p className="rounded-lg border border-[var(--rule)] bg-card p-4 text-sm">
        Check your email for a confirmation link, then come back to set up your building.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <FieldGroup>
        <Controller
          name="email"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input {...field} id="email" type="email" autoComplete="email" aria-invalid={fieldState.invalid} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          name="password"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input
                {...field}
                id="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                aria-invalid={fieldState.invalid}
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

      <Button type="submit" disabled={pending}>
        {pending ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            New here? <Link className="underline underline-offset-4" href="/signup">Create an account</Link>
          </>
        ) : (
          <>
            Already have an account? <Link className="underline underline-offset-4" href="/login">Sign in</Link>
          </>
        )}
      </p>
    </form>
  );
}
