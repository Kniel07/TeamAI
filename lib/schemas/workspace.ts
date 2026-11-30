import { z } from "zod";
import { LIMITS, PLACE_ICONS } from "@/lib/team/constants";
import { requiredText } from "./shared";

export const WorkspaceSchema = z.object({
  name: requiredText("Workspace name", LIMITS.workspaceName),
  icon: z.enum(PLACE_ICONS, "Pick an icon."),
});

export type WorkspaceInput = z.input<typeof WorkspaceSchema>;
export type WorkspaceValues = z.output<typeof WorkspaceSchema>;
