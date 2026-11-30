import { z } from "zod";

/**
 * Environment access. Public values are read with literal process.env.NEXT_PUBLIC_*
 * references so Next.js can inline them into client bundles.
 */

const PublicEnvSchema = z.object({
  supabaseUrl: z.url("NEXT_PUBLIC_SUPABASE_URL must be a URL."),
  supabaseKey: z.string().min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required."),
});

export function publicEnv() {
  const parsed = PublicEnvSchema.safeParse({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    // Accept the newer publishable key or the legacy anon key.
    supabaseKey:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (!parsed.success) {
    throw new Error(
      `Missing Supabase configuration: ${parsed.error.issues.map((i) => i.message).join(" ")} See .env.example.`,
    );
  }
  return parsed.data;
}

/** Server-only optional integrations. Each returns null when not configured. */
export function composioApiKey(): string | null {
  return process.env.COMPOSIO_API_KEY?.trim() || null;
}
