"use client";

import { useRef, useState, useTransition } from "react";
import { taskFormPatch, withCurrent } from "@/lib/changed";
import { endAfterMove, endDayProblem } from "@/lib/span";
import type { Task } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateTaskAction } from "@/server/tasks/actions";
import { stepError } from "./stepError";
import { useHeldClose } from "./useHeldClose";

/** `hidden` is filled for projects only. */
export type Option = { id: string; title: string; hidden?: boolean };

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";

/** Opened from the task row's actions menu. TaskDialogs owns `open`, not the row. */
export function TaskEditDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  ...form
}: FormProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (e: Event) => void;
}) {
  const held = useHeldClose(onOpenChange);
  return (
    <Dialog open={open} onOpenChange={held.onOpenChange}>
      <DialogContent {...held.contentProps} className="touch-targets max-h-[85dvh] overflow-y-auto" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
        </DialogHeader>
        <EditForm {...form} hold={held.hold} onSaved={() => onOpenChange(false)} />
        {held.status}
      </DialogContent>
    </Dialog>
  );
}

type FormProps = { task: Task; goals: Option[]; planItems: Option[]; projects: Option[] };

function EditForm({
  task,
  goals,
  planItems,
  projects,
  hold,
  onSaved,
}: FormProps & { hold: (save: Promise<string | null>) => Promise<string | null>; onSaved: () => void }) {
  // The task as it was when the form opened: only what the owner changed from this is sent.
  const [before] = useState(task);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [startDay, setStartDay] = useState(before.scheduledFor ?? "");
  const [endDay, setEndDay] = useState(before.endDate ?? "");
  const endTouched = useRef(false);

  // onSubmit, not action: a form action resets the fields, losing typed values on a failed save.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const patch = taskFormPatch({ ...before, priority: before.priority as 1 | 2 | 3 }, {
      title: String(form.get("title")),
      notes: str(form.get("notes")),
      priority: Number(form.get("priority")) as 1 | 2 | 3,
      scheduledFor: str(form.get("scheduledFor")),
      endDate: str(form.get("endDate")),
      includeWeekends: form.get("includeWeekends") !== null,
      dueDate: str(form.get("dueDate")),
      estimateMin: num(form.get("estimateMin")),
      ...(form.has("actualMin") && { actualMin: num(form.get("actualMin")) ?? 0 }),
      goalId: str(form.get("goalId")),
      planItemId: str(form.get("planItemId")),
      projectId: str(form.get("projectId")),
    });
    const problem = endDayProblem(str(form.get("scheduledFor")), str(form.get("endDate")));
    if (problem) return setError(problem);
    start(async () => {
      const message = await hold(stepError(updateTaskAction(before.id, patch).then(() => null)));
      if (message === null) onSaved();
      else setError(message);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <Field label="Title">
        <Input name="title" defaultValue={before.title} required maxLength={300} />
      </Field>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={before.notes ?? ""} rows={3} maxLength={5000} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priority">
          <select name="priority" defaultValue={before.priority} className={selectCls}>
            <option value={1}>High</option>
            <option value={2}>Medium</option>
            <option value={3}>Low</option>
          </select>
        </Field>
        <Field label="Estimate (min)">
          <Input type="number" name="estimateMin" min={1} max={6000} defaultValue={before.estimateMin ?? ""} />
        </Field>
        <Field label="Scheduled for">
          <Input
            type="date"
            name="scheduledFor"
            value={startDay}
            onChange={(e) => {
              setStartDay(e.target.value);
              // The server keeps the length when the start day moves, so the form shows the same.
              if (!endTouched.current) setEndDay(endAfterMove(before, e.target.value));
            }}
          />
        </Field>
        <Field label="End day">
          <Input
            type="date"
            name="endDate"
            value={endDay}
            onChange={(e) => {
              endTouched.current = true;
              setEndDay(e.target.value);
            }}
          />
        </Field>
        <Field label="Due date">
          <Input type="date" name="dueDate" defaultValue={before.dueDate ?? ""} />
        </Field>
        {before.actualMin > 0 && (
          <Field label="Earlier time (min)">
            <Input type="number" name="actualMin" min={0} max={100_000} defaultValue={before.actualMin} />
          </Field>
        )}
      </div>
      <Label className="flex items-center gap-2 text-xs font-normal text-text-muted pointer-coarse:min-h-11">
        <Checkbox name="includeWeekends" defaultChecked={before.includeWeekends} />
        Include weekends
      </Label>
      <Field label="Goal">
        <select name="goalId" defaultValue={before.goalId ?? ""} className={selectCls}>
          <option value="">None</option>
          {withCurrent(goals, before.goalId).map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Project">
        <select name="projectId" defaultValue={before.projectId ?? ""} className={selectCls}>
          <option value="">None</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Growth item">
        <select name="planItemId" defaultValue={before.planItemId ?? ""} className={selectCls}>
          <option value="">None</option>
          {withCurrent(planItems, before.planItemId).map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </Field>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Label className="grid gap-1 text-xs text-text-muted">
      {label}
      {children}
    </Label>
  );
}
