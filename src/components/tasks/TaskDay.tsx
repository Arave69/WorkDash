"use client";

import { useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, isPlanDate, todayKL } from "@/lib/dates";
import { nextMonday, nextWorkday } from "@/lib/span";
import { updateTaskAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./stepError";
import { useHeldClose } from "./useHeldClose";

const weekday = new Intl.DateTimeFormat("en-MY", { timeZone: "UTC", weekday: "long" });

/** What the choices call the next working day. */
export const dayName = (next: string, today: string) => (next === addDays(today, 1) ? "Tomorrow" : weekday.format(new Date(`${next}T12:00:00Z`)));

type ItemsProps = { task: TaskView; onMove: (day: string | null) => void; onPick: () => void };

export function DayItems({ task, onMove, onPick }: ItemsProps) {
  // Read when the menu opens: the row may have been on screen since yesterday.
  const today = todayKL();
  const next = nextWorkday(today);
  const monday = nextMonday(today);
  return (
    <>
      {task.scheduledFor !== today && <DropdownMenuItem onSelect={() => onMove(today)}>Today</DropdownMenuItem>}
      <DropdownMenuItem onSelect={() => onMove(next)}>{dayName(next, today)}</DropdownMenuItem>
      {monday !== next && <DropdownMenuItem onSelect={() => onMove(monday)}>Next Monday</DropdownMenuItem>}
      <DropdownMenuItem onSelect={onPick}>Pick a day…</DropdownMenuItem>
      {task.scheduledFor && <DropdownMenuItem onSelect={() => onMove(null)}>No day</DropdownMenuItem>}
    </>
  );
}

/** The day or span shown on the row, as a button that opens the day choices. */
export function DayButton({ text, className, buttonRef, ...items }: ItemsProps & { text: string; className: string; buttonRef: Ref<HTMLButtonElement> }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button ref={buttonRef} type="button" className={className} aria-label={`${text}, change the day of "${items.task.title}"`}>
          {text}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-auto">
        <DayItems {...items} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type DialogProps = {
  task: TaskView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (e: Event) => void;
};

export function PickDayDialog({ task, open, onOpenChange, onCloseAutoFocus }: DialogProps) {
  const held = useHeldClose(onOpenChange);
  return (
    <Dialog open={open} onOpenChange={held.onOpenChange}>
      <DialogContent {...held.contentProps} className="touch-targets" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Pick a day</DialogTitle>
          <DialogDescription className="wrap-anywhere">{task.title}</DialogDescription>
        </DialogHeader>
        <PickDay task={task} hold={held.hold} onSaved={() => onOpenChange(false)} />
        {held.status}
      </DialogContent>
    </Dialog>
  );
}

function PickDay({ task, hold, onSaved }: { task: TaskView; hold: (save: Promise<string | null>) => Promise<string | null>; onSaved: () => void }) {
  const [day, setDay] = useState(task.scheduledFor ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isPlanDate(day)) return setError("Pick a real day from 2000 to 2199.");
    setBusy(true);
    const message = await hold(stepError(updateTaskAction(task.id, { scheduledFor: day }).then(() => null)));
    setBusy(false);
    if (message === null) onSaved();
    else setError(message);
  }

  return (
    <form noValidate onSubmit={save} className="flex flex-wrap items-end gap-2">
      <Label className="grid flex-1 gap-1 text-xs text-text-muted">
        Day
        <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
      </Label>
      <Button type="submit">Save</Button>
      {error && (
        <p role="alert" className="basis-full text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
