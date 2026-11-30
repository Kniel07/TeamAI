"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { BotDialog } from "@/components/team/BotDialog";
import { DepartmentDialog } from "@/components/team/DepartmentDialog";
import { PlaceGlyph } from "@/components/team/icons";
import { TeamRail } from "@/components/team/TeamRail";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/actions/auth";
import type { WorkspaceSnapshot } from "@/lib/data/workspace";
import { BuildingElevation } from "./BuildingElevation";

export type OfficeDialog =
  | { kind: "department"; departmentId?: string }
  | { kind: "bot"; botId?: string; departmentId?: string }
  | null;

/**
 * Office page client shell (spec §7). Holds dialog state; data comes from the server
 * snapshot and refreshes after each server action (revalidatePath).
 */
export function OfficeShell({ snapshot }: { snapshot: WorkspaceSnapshot }) {
  const { workspace, departments, bots } = snapshot;
  const [dialog, setDialog] = useState<OfficeDialog>(null);

  const close = () => setDialog(null);

  return (
    <div className="grid h-dvh grid-rows-[56px_1fr]">
      <header className="flex items-center justify-between border-b border-[var(--rule)] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <PlaceGlyph icon={workspace.icon} className="size-5 shrink-0 text-[var(--accent-ink)]" aria-hidden />
          <h1 className="truncate font-semibold">{workspace.name}</h1>
        </div>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut aria-hidden /> Sign out
          </Button>
        </form>
      </header>

      <div className="grid min-h-0 grid-cols-1 md:grid-cols-[300px_1fr]">
        <TeamRail
          workspaceId={workspace.id}
          departments={departments}
          bots={bots}
          onOpen={setDialog}
        />
        <main className="hidden min-h-0 overflow-auto md:block">
          <BuildingElevation departments={departments} bots={bots} onOpen={setDialog} />
        </main>
      </div>

      <DepartmentDialog
        key={dialog?.kind === "department" ? (dialog.departmentId ?? "new") : "closed-dept"}
        open={dialog?.kind === "department"}
        workspaceId={workspace.id}
        departmentId={dialog?.kind === "department" ? dialog.departmentId : undefined}
        departments={departments}
        bots={bots}
        onClose={close}
      />
      <BotDialog
        key={dialog?.kind === "bot" ? `${dialog.botId ?? "new"}-${dialog.departmentId ?? ""}` : "closed-bot"}
        open={dialog?.kind === "bot"}
        workspaceId={workspace.id}
        botId={dialog?.kind === "bot" ? dialog.botId : undefined}
        defaultDepartmentId={dialog?.kind === "bot" ? dialog.departmentId : undefined}
        departments={departments}
        bots={bots}
        onClose={close}
      />
    </div>
  );
}
