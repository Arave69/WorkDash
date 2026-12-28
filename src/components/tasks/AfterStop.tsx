"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtMin } from "@/lib/format";
import { addStepAction, setStepDoneAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { keepFocus, openTaskDialog } from "./taskDialog";
import { stepError } from "./stepError";

/** `logged` is null when the timer was already stopped, for example in another tab. */
type Stopped = { task: TaskView; logged: number | null | "skipped"; focused: boolean; edited?: boolean };

// Outside the row: stopping can move the row to another list, or off the page. `task` is what is needed to show it there.
const stops = new Map<string, Stopped>();
const watchers = new Set<() => void>();
const none: Stopped[] = [];
let all = none;

function changed() {
  all = [...stops.values()];
  watchers.forEach((w) => w());
}
function watch(w: () => void) {
  watchers.add(w);
  return () => void watchers.delete(w);
}
export function showAfterStop(task: TaskView, logged: Stopped["logged"]) {
  stops.set(task.id, { task, logged, focused: false });
  changed();
}
export function clearAfterStop(taskId: string) {
  if (stops.delete(taskId)) changed();
}
/** The logged figure is out of date once the owner changes the time. Focus is already where they are. */
function markEdited(taskId: string) {
  const stop = stops.get(taskId);
  if (!stop) return;
  stops.set(taskId, { ...stop, focused: true, edited: true });
  changed();
}
export function useAfterStop(taskId: string) {
  return useSyncExternalStore(watch, () => stops.get(taskId), () => undefined);
}
function markFocused(stop: Stopped) {
  stop.focused = true;
}

/** What became of the time that was just stopped. */
export function stopText({ logged, edited }: Stopped): string {
  if (edited) return "Time updated";
  if (logged === "skipped") return "Not logged";
  if (logged === null) return "This timer was already stopped.";
  return logged ? `Logged ${fmtMin(logged)}` : "Less than a minute, not logged";
}

/** For stopped tasks whose row is not on the page to be seen. */
export function OrphanAfterStops({ visibleIds }: { visibleIds: string[] }) {
  const stopped = useSyncExternalStore(watch, () => all, () => none);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="space-y-2 empty:hidden">
      {stopped
        .filter((s) => !visibleIds.includes(s.task.id))
        .map((s) => (
          <div key={s.task.id} className="rounded-md border border-border bg-surface px-3 py-2">
            <p className="text-sm break-words">{s.task.title}</p>
            <AfterStop
              task={s.task}
              stop={s}
              onClose={() => {
                // There is no row to go back to, so the field for the next task takes focus.
                // Not one inside the box: those leave with the question.
                const field = [...(box.current?.parentElement?.querySelectorAll("input") ?? [])].find((i) => !box.current!.contains(i));
                if (field) field.focus();
                else keepFocus("");
                clearAfterStop(s.task.id);
              }}
            />
          </div>
        ))}
    </div>
  );
}

/** Shown once a timer is stopped. The time is already saved, so both questions can be skipped. */
export function AfterStop({ task, stop, onClose }: { task: TaskView; stop: Stopped; onClose: () => void }) {
  const { logged } = stop;
  const [ticked, setTicked] = useState<string[]>([]);
  const [finished, setFinished] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = task.steps.filter((s) => s.doneAt === null);

  const finishedField = useRef<HTMLInputElement>(null);
  const nextField = useRef<HTMLInputElement>(null);

  // Focus once per stop.
  useEffect(() => {
    if (stop.focused) return;
    let claim: ReturnType<typeof setTimeout>;
    // Waits for the stop dialog to let go of focus.
    const wait = setTimeout(() => {
      const el = heading.current;
      el?.focus();
      // A row that moves to another list mounts again at once, so the stop counts as focused only if this one stays.
      if (el && document.activeElement === el) claim = setTimeout(() => markFocused(stop), 1000);
    });
    return () => {
      clearTimeout(wait);
      clearTimeout(claim);
    };
  }, [stop]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    // Each saved answer is cleared at once, so a retry after a failure never saves it twice.
    const jobs = [
      ...open.filter((s) => ticked.includes(s.id)).map((s) => ({ send: () => setStepDoneAction(s.id, true), clear: () => setTicked((t) => t.filter((id) => id !== s.id)) })),
      ...(finished.trim() ? [{ send: () => addStepAction(task.id, finished, true), clear: () => setFinished((now) => (now === finished ? "" : now)) }] : []),
      ...(next.trim() ? [{ send: () => addStepAction(task.id, next, false), clear: () => setNext((now) => (now === next ? "" : now)) }] : []),
    ];
    for (const job of jobs) {
      const message = await stepError(job.send());
      if (message !== null) {
        setError(message);
        setSaving(false);
        return;
      }
      job.clear();
    }
    // Text typed while saving stays on screen for another Save.
    const typed = (field: HTMLInputElement | null, sent: string) => !!field && field.value !== sent && field.value.trim() !== "";
    if (typed(finishedField.current, finished) || typed(nextField.current, next)) setSaving(false);
    else onClose();
  }

  return (
    <form onSubmit={save} className="mt-2 space-y-2 border-t border-border pt-2">
      <div className="touch-targets flex flex-wrap items-center gap-x-1">
        <h3 ref={heading} tabIndex={-1} className="text-sm font-medium outline-none">
          {stopText(stop)}
        </h3>
        {(stop.edited || (typeof logged === "number" && logged > 0)) && (
          <>
            <span aria-hidden="true">·</span>
            <Button
              type="button"
              size="xs"
              variant="link"
              aria-label={`Edit the logged time of "${task.title}"`}
              onClick={(e) => openTaskDialog({ kind: "time", task, opener: e.currentTarget, onSaved: () => markEdited(task.id) })}
            >
              Edit
            </Button>
          </>
        )}
      </div>
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-xs text-text-muted">What did you finish?</legend>
        {open.map((s) => (
          <Label key={s.id} className="flex items-center gap-2 font-normal pointer-coarse:min-h-11">
            <Checkbox checked={ticked.includes(s.id)} onCheckedChange={(v) => setTicked((t) => (v === true ? [...t, s.id] : t.filter((id) => id !== s.id)))} />
            <span className="min-w-0 break-words">{s.text}</span>
          </Label>
        ))}
        <Input ref={finishedField} aria-label="Something else you finished" placeholder={open.length ? "Or type one…" : "Type one…"} maxLength={200} value={finished} onChange={(e) => setFinished(e.target.value)} />
      </fieldset>
      <Label className="grid gap-1 text-xs font-normal text-text-muted">
        What&rsquo;s next?
        <Input ref={nextField} maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} />
      </Label>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Skip
        </Button>
        <Button type="submit" size="sm" className="aria-disabled:opacity-50" aria-disabled={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}
