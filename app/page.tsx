import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getUserId } from "@/lib/supabase/server";

/** Sends signed-in visitors straight to their office; renders nothing otherwise. */
async function SignedInRedirect() {
  if (await getUserId()) redirect("/onboarding");
  return null;
}

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-24 text-center">
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
      <p className="font-mono text-sm tracking-wide text-muted-foreground">● dotty</p>
      <h1 className="max-w-xl text-4xl font-semibold tracking-tight">Run a team of AI bots from a calm little office.</h1>
      <p className="max-w-md text-muted-foreground">
        A Head bot plans the work, departments get it done, and nothing is sent, paid, published, deleted or merged
        without your say-so.
      </p>
      <div className="flex gap-3">
        <Link href="/signup" className={buttonVariants({ size: "lg" })}>
          Get started
        </Link>
        <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>
          Sign in
        </Link>
      </div>
    </main>
  );
}
