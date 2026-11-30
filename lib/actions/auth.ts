"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthSchema, type AuthInput } from "@/lib/schemas/auth";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, zodFail, type ActionResult } from "./result";

export async function signIn(input: AuthInput): Promise<ActionResult> {
  const parsed = AuthSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return fail("Email or password is incorrect.");

  redirect("/onboarding");
}

export async function signUp(input: AuthInput): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const parsed = AuthSchema.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=/onboarding` },
  });
  if (error) {
    return fail(error.message.includes("registered") ? "That email is already registered." : "Could not sign up. Please try again.");
  }

  // With email confirmation on, there is no session until the link is clicked.
  if (!data.session) return ok({ needsConfirmation: true });
  redirect("/onboarding");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
