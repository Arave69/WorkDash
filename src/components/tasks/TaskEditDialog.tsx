"use client";

import { useState, useTransition } from "react";
import type { Task } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateTaskAction } from "@/server/tasks/actions";

export type Option = { id: string; title: string };

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : Number(v));
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";

/** Opened from the task row's actions menu, so the row owns `open`. */
export function TaskEditDialog({
  task,
  goals,
  planItems,
  projects,
  open,
  onOpenChange: setOpen,
}: {
  task: Task;
  goals: Option[];
  planItems: Option[];
  projects: Option[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(form: FormData) {
    start(async () => {
      try {
        await updateTaskAction(task.id, {
          title: String(form.get("title")),
          notes: str(form.get("notes")),
          priority: Number(form.get("priority")) as 1 | 2 | 3,
          scheduledFor: str(form.get("scheduledFor")),
          dueDate: str(form.get("dueDate")),
          estimateMin: num(form.get("estimateMin")),
          actualMin: num(form.get("actualMin")) ?? 0,
          goalId: str(form.get("goalId")),
          planItemId: str(form.get("planItemId")),
          projectId: str(form.get("projectId")),
        });
        setOpen(false);
        setError(null);
      } catch {
        setError("Check the fields: title is required, minutes must be whole numbers.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
        </DialogHeader>
        <form action={submit} className="grid gap-3">
          <Field label="Title">
            <Input name="title" defaultValue={task.title} required maxLength={300} />
          </Field>
          <Field label="Notes">
            <Textarea name="notes" defaultValue={task.notes ?? ""} rows={3} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority">
              <select name="priority" defaultValue={task.priority} className={selectCls}>
                <option value={1}>High</option>
                <option value={2}>Medium</option>
                <option value={3}>Low</option>
              </select>
            </Field>
            <Field label="Scheduled for">
              <Input type="date" name="scheduledFor" defaultValue={task.scheduledFor ?? ""} />
            </Field>
            <Field label="Estimate (min)">
              <Input type="number" name="estimateMin" min={1} max={1440} defaultValue={task.estimateMin ?? ""} />
            </Field>
            <Field label="Actual (min)">
              <Input type="number" name="actualMin" min={0} defaultValue={task.actualMin} />
            </Field>
            <Field label="Due date">
              <Input type="date" name="dueDate" defaultValue={task.dueDate ?? ""} />
            </Field>
          </div>
          <Field label="Goal">
            <select name="goalId" defaultValue={task.goalId ?? ""} className={selectCls}>
              <option value="">None</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Project">
            <select name="projectId" defaultValue={task.projectId ?? ""} className={selectCls}>
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Growth item">
            <select name="planItemId" defaultValue={task.planItemId ?? ""} className={selectCls}>
              <option value="">None</option>
              {planItems.map((p) => (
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
      </DialogContent>
    </Dialog>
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
