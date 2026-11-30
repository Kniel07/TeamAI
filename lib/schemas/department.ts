import { z } from "zod";
import { FLOOR_TINT_KEYS, LIMITS, PLACE_ICONS } from "@/lib/team/constants";
import { id, optionalText, requiredText } from "./shared";

/** Fields edited in the department dialog (spec §4.3). Shared by the form and the server action. */
export const DepartmentSchema = z.object({
  id: id.optional(),
  workspaceId: id,
  name: requiredText("Name", LIMITS.departmentName),
  tint: z.enum(FLOOR_TINT_KEYS, "Pick a floor tint."),
  icon: z.enum(PLACE_ICONS, "Pick an icon."),
  description: optionalText("Description", LIMITS.departmentDescription).default(""),
});

export type DepartmentInput = z.input<typeof DepartmentSchema>;
export type DepartmentValues = z.output<typeof DepartmentSchema>;

/** Team floors, listed top to bottom exactly as the team list shows them. */
export const ReorderDepartmentsSchema = z.object({
  workspaceId: id,
  ids: z.array(id).min(1, "Nothing to reorder."),
});

export type ReorderDepartmentsValues = z.output<typeof ReorderDepartmentsSchema>;

export const DeleteDepartmentSchema = z
  .object({
    id,
    botsAction: z.enum(["move", "delete"]).optional(),
    targetDepartmentId: id.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.botsAction === "move") {
      if (!value.targetDepartmentId) {
        ctx.addIssue({
          code: "custom",
          path: ["targetDepartmentId"],
          message: "Pick a department to move the bots to.",
        });
      } else if (value.targetDepartmentId === value.id) {
        ctx.addIssue({
          code: "custom",
          path: ["targetDepartmentId"],
          message: "Pick a different department.",
        });
      }
    }
  });

export type DeleteDepartmentInput = z.input<typeof DeleteDepartmentSchema>;
export type DeleteDepartmentValues = z.output<typeof DeleteDepartmentSchema>;
