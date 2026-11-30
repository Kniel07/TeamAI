import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { listConnectedToolkits } from "@/lib/integrations/composio";
import { createClient, getUserId } from "@/lib/supabase/server";

const QuerySchema = z.object({ workspaceId: z.uuid() });

/** Connected Composio toolkits for a workspace the caller owns (feeds the bot dialog's Apps field). */
export async function GET(request: NextRequest) {
  const parsed = QuerySchema.safeParse({ workspaceId: request.nextUrl.searchParams.get("workspaceId") });
  if (!parsed.success) return NextResponse.json({ error: "workspaceId is required." }, { status: 400 });

  if (!(await getUserId())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  // RLS: only returns the row if the caller owns it.
  const supabase = await createClient();
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id")
    .eq("id", parsed.data.workspaceId)
    .maybeSingle();
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });

  try {
    const result = await listConnectedToolkits(workspace.id);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, max-age=30" } });
  } catch (error) {
    console.error("[dotty] listConnectedToolkits failed", error);
    return NextResponse.json({ error: "Couldn't load connected apps." }, { status: 502 });
  }
}
