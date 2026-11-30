import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { OfficeShell } from "@/components/office/OfficeShell";
import { getWorkspaceSnapshot } from "@/lib/data/workspace";
import { getUserId } from "@/lib/supabase/server";

export async function generateMetadata({ params }: PageProps<"/w/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await getWorkspaceSnapshot(slug);
  return { title: snapshot ? `${snapshot.workspace.name} · Dotty` : "Dotty" };
}

async function Office({ params }: { params: PageProps<"/w/[slug]">["params"] }) {
  if (!(await getUserId())) redirect("/login");

  const { slug } = await params;
  const snapshot = await getWorkspaceSnapshot(slug);
  if (!snapshot) notFound();

  return <OfficeShell snapshot={snapshot} />;
}

function OfficeLoading() {
  return (
    <div className="flex h-dvh items-center justify-center font-mono text-sm text-muted-foreground" role="status">
      Opening the office…
    </div>
  );
}

export default function OfficePage({ params }: PageProps<"/w/[slug]">) {
  return (
    <Suspense fallback={<OfficeLoading />}>
      <Office params={params} />
    </Suspense>
  );
}
