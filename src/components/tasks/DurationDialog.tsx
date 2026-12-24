"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { todayKL } from "@/lib/dates";
import { setDurationAction, updateTaskAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./TaskSteps";

const week = (weekends: boolean) => (weekends ? 7 : 5);

/** "Extend by…" menu items, for a task that has started. */
export function ExtendItems({ task, today, onExtend }: { task: TaskView; today: string; onExtend: (days: number) => void }) {
  const started = task.status === "in_progress" || (task.scheduledFor !== null && task.scheduledFor <= today);
  if (!started) return null;
  return (
    <>
      <DropdownMenuItem onSelect={() => onExtend(1)}>Extend by a day</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => onExtend(week(task.includeWeekends))}>Extend by a week</DropdownMenuItem>
    </>
  );
}

type Props = {
  task: TaskView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (e: Event) => void;
};

export function DurationDialog({ task, open, onOpenChange, onCloseAutoFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="touch-targets" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Duration</DialogTitle>
          <DialogDescription className="break-words">{task.title}</DialogDescription>
        </DialogHeader>
        <Choices task={task} onSaved={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function Choices({ task, onSaved }: { task: TaskView; onSaved: () => void }) {
  const [weekends, setWeekends] = useState(task.includeWeekends);
  const [end, setEnd] = useState(task.endDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(action: () => Promise<void>, refused: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const message = await stepError(action().then(() => null, () => refused));
    setBusy(false);
    if (message === null) onSaved();
    else setError(message);
  }

  function saveEnd(e: React.FormEvent) {
    e.preventDefault();
    if (!end) return setError("Pick an end day.");
    void save(
      // A task with no day yet starts today.
      () => updateTaskAction(task.id, { endDate: end, includeWeekends: weekends, ...(!task.scheduledFor && { scheduledFor: todayKL() }) }),
      "That didn't save. The end day cannot be before the start day.",
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[
          { label: "1 day", days: 1 },
          { label: "3 days", days: 3 },
          { label: "1 week", days: week(weekends) },
        ].map((c) => (
          <Button key={c.label} type="button" variant="secondary" className="flex-1" onClick={() => void save(() => setDurationAction(task.id, c.days, weekends), "That didn't save. Try again.")}>
            {c.label}
          </Button>
        ))}
      </div>
      <Label className="flex items-center gap-2 font-normal pointer-coarse:min-h-11">
        <Checkbox checked={weekends} onCheckedChange={(v) => setWeekends(v === true)} />
        Include weekends
      </Label>
      <form noValidate onSubmit={saveEnd} className="flex items-end gap-2">
        <Label className="grid flex-1 gap-1 text-xs text-text-muted">
          End day
          <Input type="date" min={task.scheduledFor ?? todayKL()} value={end} onChange={(e) => setEnd(e.target.value)} />
        </Label>
        <Button type="submit">Save</Button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
