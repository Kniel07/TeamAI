"use client";

import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteDepartment } from "@/lib/actions/department";
import { applyFieldErrors } from "@/lib/forms";
import {
  DeleteDepartmentSchema,
  type DeleteDepartmentInput,
  type DeleteDepartmentValues,
} from "@/lib/schemas/department";
import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { teamFloorsTopDown } from "@/lib/team/logic";

interface DeleteDepartmentDialogProps {
  open: boolean;
  department: DepartmentRow;
  departments: DepartmentRow[];
  bots: BotRow[];
  onCancel: () => void;
  onDeleted: () => void;
}

/**
 * Delete a team floor (spec §4.3). If it has bots, the owner chooses to move them to another
 * floor or delete them, and types the department name to confirm. A moved Lead becomes a
 * Worker when the target floor already has a Lead (D21).
 */
export function DeleteDepartmentDialog({ open, department, departments, bots, onCancel, onDeleted }: DeleteDepartmentDialogProps) {
  const [pending, startTransition] = useTransition();
  const [confirmName, setConfirmName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const botCount = bots.filter((b) => b.department_id === department.id).length;
  const targets = teamFloorsTopDown(departments).filter((d) => d.id !== department.id);
  const canMove = targets.length > 0;
  const confirmed = confirmName.trim() === department.name;

  const form = useForm<DeleteDepartmentInput, unknown, DeleteDepartmentValues>({
    resolver: zodResolver(DeleteDepartmentSchema),
    defaultValues: {
      id: department.id,
      botsAction: botCount > 0 ? (canMove ? "move" : "delete") : undefined,
      targetDepartmentId: canMove ? targets[0].id : undefined,
    },
  });
  const botsAction = useWatch({ control: form.control, name: "botsAction" });

  const onSubmit = form.handleSubmit((values) => {
    if (!confirmed) return;
    setFormError(null);
    startTransition(async () => {
      const result = await deleteDepartment(values);
      if (!result.ok) {
        setFormError(result.error);
        applyFieldErrors(form, result.fieldErrors);
        return;
      }
      toast.success(`${department.name} deleted.`);
      onDeleted();
    });
  });

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <AlertDialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {department.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {botCount === 0
                ? "This floor has no bots. The floors above it move down one level."
                : `This floor has ${botCount} ${botCount === 1 ? "bot" : "bots"}. Choose what happens to ${botCount === 1 ? "it" : "them"}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <FieldGroup>
            {botCount > 0 && (
              <Controller
                name="botsAction"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <RadioGroup value={field.value ?? ""} onValueChange={field.onChange} aria-label="What happens to the bots">
                      {canMove && (
                        <Field orientation="horizontal">
                          <RadioGroupItem value="move" id="bots-move" />
                          <FieldLabel htmlFor="bots-move" className="font-normal">
                            Move {botCount === 1 ? "it" : "them"} to another department
                          </FieldLabel>
                        </Field>
                      )}
                      <Field orientation="horizontal">
                        <RadioGroupItem value="delete" id="bots-delete" />
                        <FieldLabel htmlFor="bots-delete" className="font-normal">
                          Delete {botCount === 1 ? "the bot" : `all ${botCount} bots`}
                        </FieldLabel>
                      </Field>
                    </RadioGroup>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}

            {botCount > 0 && botsAction === "move" && canMove && (
              <Controller
                name="targetDepartmentId"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="move-target">Move to</FieldLabel>
                    <Select
                      value={field.value ?? null}
                      onValueChange={(value) => field.onChange(value ?? undefined)}
                      items={Object.fromEntries(targets.map((d) => [d.id, d.name]))}
                    >
                      <SelectTrigger id="move-target" className="w-full" aria-invalid={fieldState.invalid}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {targets.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}

            <Field>
              <FieldLabel htmlFor="confirm-name">
                Type <span className="font-mono">{department.name}</span> to confirm
              </FieldLabel>
              <Input
                id="confirm-name"
                value={confirmName}
                onChange={(event) => setConfirmName(event.target.value)}
                autoComplete="off"
              />
            </Field>
          </FieldGroup>

          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}

          <AlertDialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={!confirmed || pending}>
              {pending ? "Deleting…" : "Delete department"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
