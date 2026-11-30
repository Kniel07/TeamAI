"use client";

import { useMemo, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { reorderDepartments, saveDepartment } from "@/lib/actions/department";
import { applyFieldErrors } from "@/lib/forms";
import { DepartmentSchema, type DepartmentInput, type DepartmentValues } from "@/lib/schemas/department";
import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { LIMITS } from "@/lib/team/constants";
import { moveInList, teamFloorsTopDown } from "@/lib/team/logic";
import { DeleteDepartmentDialog } from "./DeleteDepartmentDialog";
import { IconPicker, TintPicker } from "./pickers";

interface DepartmentDialogProps {
  open: boolean;
  workspaceId: string;
  /** Undefined = create. Only team floors are editable (D5). */
  departmentId?: string;
  departments: DepartmentRow[];
  bots: BotRow[];
  onClose: () => void;
}

/** Create / edit a department (spec §4.3): name, floor tint, icon, description, order, delete. */
export function DepartmentDialog({ open, workspaceId, departmentId, departments, bots, onClose }: DepartmentDialogProps) {
  const department = departments.find((d) => d.id === departmentId && d.kind === "team");
  const editing = Boolean(department);
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const teamFloors = useMemo(() => teamFloorsTopDown(departments), [departments]);
  const index = department ? teamFloors.findIndex((d) => d.id === department.id) : -1;

  const form = useForm<DepartmentInput, unknown, DepartmentValues>({
    resolver: zodResolver(DepartmentSchema),
    mode: "onTouched",
    defaultValues: {
      id: department?.id,
      workspaceId,
      name: department?.name ?? "",
      tint: (department?.tint as DepartmentInput["tint"]) ?? "sage",
      icon: (department?.icon as DepartmentInput["icon"]) ?? "building",
      description: department?.description ?? "",
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await saveDepartment(values);
      if (!result.ok) {
        setFormError(result.error);
        applyFieldErrors(form, result.fieldErrors);
        return;
      }
      toast.success(editing ? "Department saved." : `${result.data.name} added on top of your team floors.`);
      onClose();
    });
  });

  const move = (delta: -1 | 1) => {
    if (index < 0) return;
    const ids = moveInList(
      teamFloors.map((d) => d.id),
      index,
      delta,
    );
    startTransition(async () => {
      const result = await reorderDepartments({ workspaceId, ids });
      if (!result.ok) toast.error(result.error);
    });
  };

  return (
    <>
      <Dialog open={open && !deleteOpen} onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit department" : "New department"}</DialogTitle>
              <DialogDescription>
                {editing ? "Each department is one floor of your building." : "New departments open just below the Head floor."}
              </DialogDescription>
            </DialogHeader>

            <FieldGroup>
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="department-name">Name</FieldLabel>
                    <Input
                      {...field}
                      id="department-name"
                      maxLength={LIMITS.departmentName}
                      placeholder="Sales"
                      autoFocus
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                name="tint"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel id="department-tint-label">Floor tint</FieldLabel>
                    <TintPicker
                      id="department-tint"
                      aria-labelledby="department-tint-label"
                      value={field.value}
                      onChange={field.onChange}
                      invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                name="icon"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel id="department-icon-label">Icon</FieldLabel>
                    <IconPicker
                      id="department-icon"
                      aria-labelledby="department-icon-label"
                      value={field.value}
                      onChange={field.onChange}
                      invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              <Controller
                name="description"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="department-description">Description</FieldLabel>
                    <Textarea
                      {...field}
                      id="department-description"
                      rows={2}
                      maxLength={LIMITS.departmentDescription}
                      placeholder="What this floor is for"
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldDescription>Shown to the bots so they know what this floor does.</FieldDescription>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />

              {editing && (
                <Field orientation="horizontal">
                  <FieldLabel>Floor order</FieldLabel>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {index + 1} of {teamFloors.length} from the top
                    </span>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      aria-label="Move up one floor"
                      disabled={pending || index <= 0}
                      onClick={() => move(-1)}
                    >
                      <ChevronUp />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="outline"
                      aria-label="Move down one floor"
                      disabled={pending || index < 0 || index >= teamFloors.length - 1}
                      onClick={() => move(1)}
                    >
                      <ChevronDown />
                    </Button>
                  </div>
                </Field>
              )}
            </FieldGroup>

            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}

            {editing && <Separator />}

            <DialogFooter className="sm:justify-between">
              {editing ? (
                <Button type="button" variant="destructive" onClick={() => setDeleteOpen(true)}>
                  Delete department…
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? "Saving…" : editing ? "Save" : "Add department"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {department && (
        <DeleteDepartmentDialog
          open={open && deleteOpen}
          department={department}
          departments={departments}
          bots={bots}
          onCancel={() => setDeleteOpen(false)}
          onDeleted={() => {
            setDeleteOpen(false);
            onClose();
          }}
        />
      )}
    </>
  );
}
