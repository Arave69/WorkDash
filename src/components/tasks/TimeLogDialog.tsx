"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { todayKL } from "@/lib/dates";
import type { WorkLog } from "@/server/db/schema";
import { addLogAction, deleteLogAction, listLogAction, updateLogAction, updateTaskAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./TaskSteps";

type Props = {
  task: TaskView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (e: Event) => void;
};

export function TimeLogDialog({ task, open, onOpenChange, onCloseAutoFocus }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="touch-targets max-h-[85dvh] overflow-y-auto" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Time</DialogTitle>
          <DialogDescription className="break-words">{task.title}</DialogDescription>
        </DialogHeader>
        <Log task={task} />
      </DialogContent>
    </Dialog>
  );
}

const LOAD_ERROR = "The log didn't load. Close this and try again.";

function Log({ task }: { task: TaskView }) {
  const [rows, setRows] = useState<WorkLog[] | null>(null);
  const [earlier, setEarlier] = useState(task.actualMin);
  const [loadError, setLoadError] = useState<string | null>(null);
  const addMinutes = useRef<HTMLInputElement>(null);

  const load = () =>
    listLogAction(task.id).then(
      (list) => {
        setRows(list);
        setLoadError(null);
      },
      () => setLoadError(LOAD_ERROR),
    );

  useEffect(() => {
    void listLogAction(task.id).then(setRows, () => setLoadError(LOAD_ERROR));
  }, [task.id]);

  return (
    <div className="space-y-3">
      {loadError && (
        <p role="alert" className="text-xs text-danger">
          {loadError}
        </p>
      )}
      {!rows && !loadError && <p className="text-xs text-text-muted">Loading…</p>}
      <ul aria-label="Time entries" className="space-y-2">
        {rows?.map((r) => (
          <Entry
            key={r.id}
            row={r}
            onSave={async (day, minutes) => {
              const message = await stepError(updateLogAction(r.id, { day, minutes }));
              if (message === null) await load();
              return message;
            }}
            onDelete={async () => {
              const message = await stepError(deleteLogAction(r.id).then(() => null));
              if (message === null) {
                addMinutes.current?.focus();
                await load();
              }
              return message;
            }}
          />
        ))}
        {earlier > 0 && (
          <Earlier
            minutes={earlier}
            onSave={async (minutes) => {
              const message = await stepError(updateTaskAction(task.id, { actualMin: minutes }).then(() => null));
              if (message === null) setEarlier(minutes);
              return message;
            }}
          />
        )}
      </ul>
      <AddTime
        minutesRef={addMinutes}
        onAdd={async (day, minutes) => {
          const message = await stepError(addLogAction(task.id, { day, minutes }));
          if (message === null) await load();
          return message;
        }}
      />
    </div>
  );
}

/** Runs when focus leaves the line, not when it moves between the line's own controls. */
const onLeave = (save: () => void) => (e: React.FocusEvent) => {
  if (!e.currentTarget.contains(e.relatedTarget)) save();
};

function Alert({ message }: { message: string | null }) {
  return (
    message && (
      <p role="alert" className="basis-full text-xs text-danger">
        {message}
      </p>
    )
  );
}

function Entry({ row, onSave, onDelete }: { row: WorkLog; onSave: (day: string, minutes: number) => Promise<string | null>; onDelete: () => Promise<string | null> }) {
  const [day, setDay] = useState(row.day);
  const [minutes, setMinutes] = useState(String(row.minutes));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (day !== row.day || minutes !== String(row.minutes)) setError(await onSave(day, Number(minutes)));
    else setError(null);
  }

  return (
    <li>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onBlur={onLeave(() => void save())}
        className="flex flex-wrap items-center gap-2"
      >
        <Input type="date" aria-label={`Day of the ${row.minutes} minute entry`} max={todayKL()} value={day} onChange={(e) => setDay(e.target.value)} className="flex-1" />
        <Input type="number" aria-label={`Minutes on ${row.day}`} min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
        <Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete ${row.minutes} minutes on ${row.day}`} onClick={async () => setError(await onDelete())}>
          <Trash2Icon />
        </Button>
        {/* Lets Enter submit a form with two fields. */}
        <button type="submit" hidden />
        <Alert message={error} />
      </form>
    </li>
  );
}

/** Time recorded before entries had days: one total, edited as a whole. */
function Earlier({ minutes: saved, onSave }: { minutes: number; onSave: (minutes: number) => Promise<string | null> }) {
  const [minutes, setMinutes] = useState(String(saved));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const value = Number(minutes);
    if (minutes === String(saved)) setError(null);
    else if (minutes === "" || !Number.isInteger(value) || value < 0 || value > 100_000) setError("Enter whole minutes, 0 or more.");
    else setError(await onSave(value));
  }

  return (
    <li>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onBlur={onLeave(() => void save())}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="flex-1 text-xs text-text-muted">Earlier time</span>
        <Input type="number" aria-label="Earlier time in minutes" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
        {/* Keeps the minutes in line with the entries above, which end in a delete button. */}
        <span aria-hidden="true" className="w-7" />
        <Alert message={error} />
      </form>
    </li>
  );
}

function AddTime({ minutesRef, onAdd }: { minutesRef: React.Ref<HTMLInputElement>; onAdd: (day: string, minutes: number) => Promise<string | null> }) {
  const [day, setDay] = useState(() => todayKL());
  const [minutes, setMinutes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const adding = useRef(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (adding.current) return;
    adding.current = true;
    const sent = minutes;
    const message = await onAdd(day, Number(sent));
    setError(message);
    if (message === null) setMinutes((now) => (now === sent ? "" : now));
    adding.current = false;
  }

  return (
    <form noValidate onSubmit={add} className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
      <h3 className="basis-full text-xs text-text-muted">Add time</h3>
      <Input type="date" aria-label="Day to add time to" max={todayKL()} value={day} onChange={(e) => setDay(e.target.value)} className="flex-1" />
      <Input ref={minutesRef} type="number" aria-label="Minutes to add" placeholder="min" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
      <Button type="submit" size="sm">
        Add
      </Button>
      <Alert message={error} />
    </form>
  );
}
