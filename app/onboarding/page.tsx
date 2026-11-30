import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CreateWorkspaceForm } from "@/components/onboarding/CreateWorkspaceForm";
import { getMyWorkspaces } from "@/lib/data/workspace";
import { getUserId } from "@/lib/supabase/server";

export const metadata = { title: "Set up your building · Dotty" };

/** One building per owner in the UI flow: go straight to it if it already exists. */
async function OnboardingGate() {
  if (!(await getUserId())) redirect("/login");
  const workspaces = await getMyWorkspaces();
  if (workspaces.length > 0) redirect(`/w/${workspaces[0].slug}`);
  return <CreateWorkspaceForm />;
}

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <p className="mb-8 font-mono text-sm tracking-wide text-muted-foreground">● dotty · set up</p>
        <h1 className="mb-1 text-2xl font-semibold">Name your building</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          You&apos;ll start with a Head bot on the top floor and four departments: Assistant, Research, Content and
          Engineering. You can change all of it later.
        </p>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Checking your account…</p>}>
          <OnboardingGate />
        </Suspense>
      </div>
    </main>
  );
}
