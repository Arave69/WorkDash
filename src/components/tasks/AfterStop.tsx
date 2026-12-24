"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fmtMin } from "@/lib/format";
import { addStepAction, setStepDoneAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./TaskSteps";

/** Shown under the row once a timer is stopped. The time is already saved, so both questions can be skipped. */
export function AfterStop({ task, logged, onClose }: { task: TaskView; logged: number | "skipped"; onClose: () => void }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [finished, setFinished] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = task.steps.filter((s) => s.doneAt === null);

  useEffect(() => heading.current?.focus(), []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    // Each saved answer is cleared at once, so a retry after a failure never saves it twice.
    const jobs = [
      ...open.filter((s) => ticked.includes(s.id)).map((s) => ({ send: () => setStepDoneAction(s.id, true), clear: () => setTicked((t) => t.filter((id) => id !== s.id)) })),
      ...(finished.trim() ? [{ send: () => addStepAction(task.id, finished, true), clear: () => setFinished("") }] : []),
      ...(next.trim() ? [{ send: () => addStepAction(task.id, next, false), clear: () => setNext("") }] : []),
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
    onClose();
  }

  return (
    <form onSubmit={save} className="mt-2 space-y-2 border-t border-border pt-2">
      <h3 ref={heading} tabIndex={-1} className="text-sm font-medium outline-none">
        {logged === "skipped" ? "Not logged" : logged ? `Logged ${fmtMin(logged)}` : "Less than a minute, not logged"}
      </h3>
      <fieldset className="space-y-1.5">
        <legend className="mb-1 text-xs text-text-muted">What did you finish?</legend>
        {open.map((s) => (
          <Label key={s.id} className="flex items-center gap-2 font-normal">
            <Checkbox checked={ticked.includes(s.id)} onCheckedChange={(v) => setTicked((t) => (v === true ? [...t, s.id] : t.filter((id) => id !== s.id)))} />
            <span className="min-w-0 break-words">{s.text}</span>
          </Label>
        ))}
        <Input aria-label="Something else you finished" placeholder={open.length ? "Or type one…" : "Type one…"} maxLength={200} value={finished} onChange={(e) => setFinished(e.target.value)} />
      </fieldset>
      <Label className="grid gap-1 text-xs font-normal text-text-muted">
        What&rsquo;s next?
        <Input maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} />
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
        <Button type="submit" size="sm" disabled={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}
