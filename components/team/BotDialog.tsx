"use client";

import { useMemo, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TriangleAlert } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { deleteBot, saveBot } from "@/lib/actions/bot";
import { DEFAULT_MODEL, MODELS, MODEL_IDS } from "@/lib/ai/models";
import { applyFieldErrors } from "@/lib/forms";
import { BotSchema, type BotInput, type BotValues } from "@/lib/schemas/bot";
import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { ALL_APPS, LIMITS, SCHEDULES, SCHEDULE_KEYS } from "@/lib/team/constants";
import { leadToReplace, teamFloorsTopDown } from "@/lib/team/logic";
import { AppAccessField } from "./AppAccessField";
import { BotAvatar } from "./BotAvatar";
import { AvatarPicker, ColourPicker } from "./pickers";

const NONE = "none";

interface BotDialogProps {
  open: boolean;
  workspaceId: string;
  /** Undefined = create. */
  botId?: string;
  /** Pre-selected floor when creating from a floor's "+" button. */
  defaultDepartmentId?: string;
  departments: DepartmentRow[];
  bots: BotRow[];
  onClose: () => void;
}

/**
 * Create / edit a bot (spec §4.2). For the Head, floor and position are fixed and it can't
 * be deleted (D4). Choosing Lead on a floor that has one warns that the current Lead will
 * become a Worker (D21). Apps are chosen per bot (D16); new Leads and Workers default to all.
 */
export function BotDialog({ open, workspaceId, botId, defaultDepartmentId, departments, bots, onClose }: BotDialogProps) {
  const bot = bots.find((b) => b.id === botId);
  const editing = Boolean(bot);
  const isHead = bot?.rank === "head";
  const teamFloors = useMemo(() => teamFloorsTopDown(departments), [departments]);

  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const form = useForm<BotInput, unknown, BotValues>({
    resolver: zodResolver(BotSchema),
    mode: "onTouched",
    defaultValues: bot
      ? {
          id: bot.id,
          workspaceId,
          departmentId: bot.department_id,
          name: bot.name,
          roleTitle: bot.role_title,
          rank: bot.rank,
          avatar: bot.avatar as BotInput["avatar"],
          colour: bot.colour as BotInput["colour"],
          instructions: bot.instructions,
          appKeys: bot.app_keys,
          model: (bot.model as BotInput["model"]) ?? null,
          schedule: (bot.schedule as BotInput["schedule"]) ?? null,
        }
      : {
          workspaceId,
          departmentId: defaultDepartmentId ?? teamFloors[0]?.id ?? "",
          name: "",
          roleTitle: "",
          rank: "worker",
          avatar: "bot",
          colour: "slate",
          instructions: "",
          appKeys: [ALL_APPS], // D16 default for Leads and Workers
          model: null,
          schedule: null,
        },
  });

  const [departmentId, rank, avatar, colour] = useWatch({
    control: form.control,
    name: ["departmentId", "rank", "avatar", "colour"],
  });
  const replacing = !isHead && rank === "lead" ? leadToReplace(bots, departmentId, bot?.id) : null;
  const floorName = (id: string) => departments.find((d) => d.id === id)?.name ?? "";

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      const result = await saveBot(values);
      if (!result.ok) {
        setFormError(result.error);
        applyFieldErrors(form, result.fieldErrors);
        return;
      }
      toast.success(
        replacing
          ? `${result.data.name} is now Lead of ${floorName(result.data.department_id)}. ${replacing.name} is a Worker.`
          : editing
            ? `${result.data.name} saved.`
            : `${result.data.name} joined ${floorName(result.data.department_id)}.`,
      );
      onClose();
    });
  });

  const onDelete = () => {
    if (!bot) return;
    startTransition(async () => {
      const result = await deleteBot({ id: bot.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${bot.name} deleted.`);
      setConfirmDelete(false);
      onClose();
    });
  };

  const noFloors = !isHead && teamFloors.length === 0;

  return (
    <>
      <Dialog open={open && !confirmDelete} onOpenChange={(next) => !next && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <BotAvatar avatar={avatar} colour={colour} head={isHead} size="lg" />
                <div>
                  <DialogTitle>{isHead ? "Edit the Head" : editing ? "Edit bot" : "New bot"}</DialogTitle>
                  <DialogDescription>
                    {isHead
                      ? "The Head plans work for the whole team from the top floor. There's always exactly one."
                      : "Bots work on a department floor as its Lead or as a Worker."}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {noFloors ? (
              <p className="text-sm text-muted-foreground">Add a department first. Bots need a floor to work on.</p>
            ) : (
              <FieldGroup>
                <Controller
                  name="avatar"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel id="bot-avatar-label">Avatar</FieldLabel>
                      <AvatarPicker id="bot-avatar" aria-labelledby="bot-avatar-label" value={field.value} onChange={field.onChange} invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  name="colour"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel id="bot-colour-label">Colour</FieldLabel>
                      <ColourPicker id="bot-colour" aria-labelledby="bot-colour-label" value={field.value} onChange={field.onChange} invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />

                <div className="grid gap-5 sm:grid-cols-2">
                  <Controller
                    name="name"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="bot-name">Name</FieldLabel>
                        <Input {...field} id="bot-name" maxLength={LIMITS.botName} placeholder="Linden" aria-invalid={fieldState.invalid} />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                  <Controller
                    name="roleTitle"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="bot-role">Role</FieldLabel>
                        <Input {...field} id="bot-role" maxLength={LIMITS.roleTitle} placeholder="Senior developer" aria-invalid={fieldState.invalid} />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                </div>

                {!isHead && (
                  <>
                    <Controller
                      name="departmentId"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid}>
                          <FieldLabel htmlFor="bot-floor">Department (floor)</FieldLabel>
                          <Select
                            value={field.value || null}
                            onValueChange={(value) => field.onChange(value ?? "")}
                            items={Object.fromEntries(teamFloors.map((d) => [d.id, d.name]))}
                          >
                            <SelectTrigger id="bot-floor" className="w-full" aria-invalid={fieldState.invalid}>
                              <SelectValue placeholder="Choose a floor" />
                            </SelectTrigger>
                            <SelectContent>
                              {teamFloors.map((d) => (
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

                    <Controller
                      name="rank"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <FieldSet data-invalid={fieldState.invalid}>
                          <FieldLegend variant="label">Position</FieldLegend>
                          <RadioGroup value={field.value} onValueChange={field.onChange} className="flex gap-6">
                            <Field orientation="horizontal">
                              <RadioGroupItem value="worker" id="rank-worker" />
                              <FieldLabel htmlFor="rank-worker" className="font-normal">Worker</FieldLabel>
                            </Field>
                            <Field orientation="horizontal">
                              <RadioGroupItem value="lead" id="rank-lead" />
                              <FieldLabel htmlFor="rank-lead" className="font-normal">Lead</FieldLabel>
                            </Field>
                          </RadioGroup>
                          <FieldDescription>One Lead per department. The Head and Leads can assign tasks to any bot.</FieldDescription>
                          {replacing && (
                            <p role="status" className="flex items-start gap-2 rounded-md bg-[var(--status-warn)]/15 px-3 py-2 text-sm">
                              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[var(--status-warn)]" aria-hidden />
                              {form.getValues("name") || "This bot"} will replace {replacing.name} as Lead. {replacing.name} becomes a Worker.
                            </p>
                          )}
                          <FieldError errors={[fieldState.error]} />
                        </FieldSet>
                      )}
                    />
                  </>
                )}

                <Controller
                  name="instructions"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="bot-instructions">Instructions</FieldLabel>
                      <Textarea
                        {...field}
                        id="bot-instructions"
                        rows={4}
                        maxLength={LIMITS.instructions}
                        placeholder="What this bot does, how it should work, and what to ask you about."
                        aria-invalid={fieldState.invalid}
                      />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />

                <Controller
                  name="appKeys"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <AppAccessField
                      workspaceId={workspaceId}
                      value={field.value}
                      onChange={field.onChange}
                      error={fieldState.error}
                      enabled={open}
                    />
                  )}
                />

                <div className="grid gap-5 sm:grid-cols-2">
                  <Controller
                    name="schedule"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="bot-schedule">Schedule</FieldLabel>
                        <Select
                          value={field.value ?? NONE}
                          onValueChange={(value) => field.onChange(value === NONE || !value ? null : value)}
                          items={{ [NONE]: "Off", ...Object.fromEntries(SCHEDULE_KEYS.map((k) => [k, SCHEDULES[k].label])) }}
                        >
                          <SelectTrigger id="bot-schedule" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Off</SelectItem>
                            {SCHEDULE_KEYS.map((key) => (
                              <SelectItem key={key} value={key}>
                                {SCHEDULES[key].label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FieldDescription>Runs in your workspace timezone.</FieldDescription>
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                  <Controller
                    name="model"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <FieldLabel htmlFor="bot-model">Model</FieldLabel>
                        <Select
                          value={field.value ?? NONE}
                          onValueChange={(value) => field.onChange(value === NONE || !value ? null : value)}
                          items={{
                            [NONE]: `Default · ${MODELS[DEFAULT_MODEL].short}`,
                            ...Object.fromEntries(MODEL_IDS.map((m) => [m, MODELS[m].label])),
                          }}
                        >
                          <SelectTrigger id="bot-model" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Default · {MODELS[DEFAULT_MODEL].short}</SelectItem>
                            {MODEL_IDS.map((model) => (
                              <SelectItem key={model} value={model}>
                                {MODELS[model].label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                </div>
              </FieldGroup>
            )}

            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}

            <DialogFooter className="sm:justify-between">
              {editing && !isHead ? (
                <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
                  Delete bot…
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending || noFloors}>
                  {pending ? "Saving…" : editing ? "Save bot" : "Add bot"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {bot && !isHead && (
        <AlertDialog open={open && confirmDelete} onOpenChange={(next) => !next && setConfirmDelete(false)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {bot.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {bot.name} will be removed from {floorName(bot.department_id)}. This can&apos;t be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button type="button" variant="destructive" disabled={pending} onClick={onDelete}>
                {pending ? "Deleting…" : "Delete bot"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
