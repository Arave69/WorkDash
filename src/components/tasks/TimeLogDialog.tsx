"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { changedFields } from "@/lib/changed";
import { todayKL } from "@/lib/dates";
import type { WorkLog } from "@/server/db/schema";
import { addLogAction, deleteLogAction, listLogAction, updateLogAction, updateTaskAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./stepError";
import { useHeldClose } from "./useHeldClose";

type Props = {
  task: TaskView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (e: Event) => void;
  /** Called after each change that was saved. */
  onSaved?: () => void;
  /** The day "Add time" starts on. Left out, today. */
  day?: string;
};

export function TimeLogDialog({ task, open, onOpenChange, onCloseAutoFocus, onSaved, day }: Props) {
  const held = useHeldClose(onOpenChange);
  return (
    <Dialog open={open} onOpenChange={held.onOpenChange}>
      <DialogContent {...held.contentProps} className="touch-targets max-h-[85dvh] overflow-y-auto" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Time</DialogTitle>
          <DialogDescription className="wrap-anywhere">{task.title}</DialogDescription>
        </DialogHeader>
        <Log task={task} day={day} hold={held.hold} onSaved={onSaved} />
        {held.status}
      </DialogContent>
    </Dialog>
  );
}

const LOAD_ERROR = "The log didn't load. Close this and try again.";

function Log({ task, day, hold, onSaved }: { task: TaskView; day?: string; hold: (save: Promise<string | null>) => Promise<string | null>; onSaved?: () => void }) {
  const [log, setLog] = useState<Awaited<ReturnType<typeof listLogAction>> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const addMinutes = useRef<HTMLInputElement>(null);

  const load = useCallback(
    () =>
      listLogAction(task.id).then(
        (loaded) => {
          setLog(loaded);
          setLoadError(null);
        },
        () => setLoadError(LOAD_ERROR),
      ),
    [task.id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /** Every change goes through here: it holds the dialog open, then shows the new state. */
  async function change(save: Promise<string | null>) {
    const message = await hold(save);
    if (message === null) {
      onSaved?.();
      await load();
    }
    return message;
  }

  return (
    <div className="space-y-3">
      {loadError && (
        <p role="alert" className="text-xs text-danger">
          {loadError}
        </p>
      )}
      {!log && !loadError && <p className="text-xs text-text-muted">Loading…</p>}
      <ul aria-label="Time entries" className="space-y-2">
        {log?.rows.map((r) => (
          <Entry
            key={r.id}
            row={r}
            onSave={(patch) => change(stepError(updateLogAction(r.id, patch)))}
            onDelete={async () => {
              const message = await change(stepError(deleteLogAction(r.id).then(() => null)));
              if (message === null) addMinutes.current?.focus();
              return message;
            }}
          />
        ))}
        {!!log?.earlier && (
          <Earlier
            minutes={log.earlier}
            onSave={(text) => {
              const minutes = Number(text);
              const whole = text !== "" && Number.isInteger(minutes) && minutes >= 0 && minutes <= 100_000;
              return change(whole ? stepError(updateTaskAction(task.id, { actualMin: minutes }).then(() => null)) : Promise.resolve("Enter whole minutes from 0 to 100,000."));
            }}
          />
        )}
      </ul>
      <AddTime minutesRef={addMinutes} startDay={day} onAdd={(day, minutes) => change(stepError(addLogAction(task.id, { day, minutes })))} />
    </div>
  );
}

/** Runs when focus leaves the line, not when it moves between the line's own controls. */
const onLeave = (save: () => void) => (e: React.FocusEvent) => {
  if (!e.currentTarget.contains(e.relatedTarget)) save();
};

/** A field's text. Until it is edited it follows the saved value, which another tab may have changed. */
function useDraft(saved: string) {
  const [text, setText] = useState(saved);
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    if (text === shown) setText(saved);
  }
  return [text, setText] as const;
}

function Alert({ message }: { message: string | null }) {
  return (
    message && (
      <p role="alert" className="basis-full text-xs text-danger">
        {message}
      </p>
    )
  );
}

type LogPatch = { day?: string; minutes?: number };

/** One log line. `title` goes into the accessible names where the line is not already under its task. */
export function Entry({
  row,
  title,
  onSave,
  onDelete,
  initialError = null,
  focusDelete,
}: {
  row: WorkLog;
  title?: string;
  onSave: (patch: LogPatch) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  initialError?: string | null;
  focusDelete?: boolean;
}) {
  const [day, setDay] = useDraft(row.day);
  const [minutes, setMinutes] = useDraft(String(row.minutes));
  const [error, setError] = useState(initialError);

  const of = title === undefined ? "" : ` of "${title}"`;

  async function save() {
    const patch = changedFields<LogPatch>(row, { day, minutes: Number(minutes) });
    setError(Object.keys(patch).length ? await onSave(patch) : null);
  }

  function cancel(e: React.KeyboardEvent) {
    if (e.key !== "Escape") return;
    setDay(row.day);
    setMinutes(String(row.minutes));
    setError(null);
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
        onKeyDown={cancel}
        className="flex flex-wrap items-center gap-2"
      >
        <Input type="date" aria-label={`Day of the ${row.minutes} minute entry${of}`} max={todayKL()} value={day} onChange={(e) => setDay(e.target.value)} className="flex-1" />
        <Input type="number" aria-label={`Minutes on ${row.day}${of}`} min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
        <Button type="button" size="icon-sm" variant="ghost" autoFocus={focusDelete} aria-label={`Delete ${row.minutes} minutes on ${row.day}${of}`} onClick={async () => setError(await onDelete())}>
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
function Earlier({ minutes: saved, onSave }: { minutes: number; onSave: (minutes: string) => Promise<string | null> }) {
  const [minutes, setMinutes] = useDraft(String(saved));
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (minutes !== String(saved)) setError(await onSave(minutes));
    else setError(null);
  }

  function cancel(e: React.KeyboardEvent) {
    if (e.key !== "Escape") return;
    setMinutes(String(saved));
    setError(null);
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
        onKeyDown={cancel}
        className="flex flex-wrap items-center gap-2"
      >
        <span className="flex-1 text-xs text-text-muted">Earlier time</span>
        <Input type="number" aria-label="Earlier time in minutes" min={0} max={100_000} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
        {/* Keeps the minutes in line with the entries above, which end in a delete button. */}
        <span aria-hidden="true" className="w-7" />
        <Alert message={error} />
      </form>
    </li>
  );
}

function AddTime({ minutesRef, startDay, onAdd }: { minutesRef: React.Ref<HTMLInputElement>; startDay?: string; onAdd: (day: string, minutes: number) => Promise<string | null> }) {
  // The given day, else today, until another day is picked, also when the dialog stays open past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? startDay ?? todayKL();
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
      <Input type="date" aria-label="Day to add time to" max={todayKL()} value={day} onChange={(e) => setPicked(e.target.value)} className="flex-1" />
      <Input ref={minutesRef} type="number" aria-label="Minutes to add" placeholder="min" min={1} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-20" />
      <Button type="submit" size="sm">
        Add
      </Button>
      <Alert message={error} />
    </form>
  );
}
