import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata = { title: "Sign in · Dotty" };

async function ConfirmError({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const { error } = await searchParams;
  if (error !== "confirm") return null;
  return (
    <p role="alert" className="mb-4 text-sm text-destructive">
      That confirmation link didn&apos;t work. It may have expired. Try signing in, or sign up again.
    </p>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Welcome back</h1>
      <p className="mb-6 text-sm text-muted-foreground">Sign in to your office.</p>
      <Suspense fallback={null}>
        <ConfirmError searchParams={searchParams} />
      </Suspense>
      <AuthForm mode="login" />
    </>
  );
}
