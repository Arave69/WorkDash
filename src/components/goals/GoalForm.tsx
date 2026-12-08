"use client";

import { useState, useTransition } from "react";
import type { Goal } from "@/server/db/schema";
import type { GoalWithProgress } from "@/server/goals/service";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createGoalAction, updateGoalAction } from "@/server/goals/actions";
import { defaultTarget, HORIZON_LABEL, HORIZONS } from "@/lib/horizons";

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

/** Lives inside the dialog content, so it starts fresh each time the dialog opens. */
function HorizonFields({ goal, defaultHorizon, today }: { goal?: Goal; defaultHorizon: Goal["horizon"]; today: string }) {
  const [horizon, setHorizon] = useState(goal?.horizon ?? defaultHorizon);
  const [target, setTarget] = useState(goal ? (goal.targetDate ?? "") : (defaultTarget(defaultHorizon, today) ?? ""));
  return (
    <div className="grid grid-cols-2 gap-3">
      <Label className="grid gap-1 text-xs text-text-muted">
        Horizon
        <select
          name="horizon"
          value={horizon}
          onChange={(e) => {
            const h = e.target.value as Goal["horizon"];
            // follow the horizon only while the date is empty or still the old horizon's default
            if (!target || target === defaultTarget(horizon, today)) setTarget(defaultTarget(h, today) ?? "");
            setHorizon(h);
          }}
          className={selectCls}
        >
          {HORIZONS.map((h) => (
            <option key={h} value={h}>
              {HORIZON_LABEL[h]}
            </option>
          ))}
        </select>
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted">
        Target date
        <Input type="date" name="targetDate" value={target} onChange={(e) => setTarget(e.target.value)} />
      </Label>
    </div>
  );
}

/** Edit only. Progress follows linked tasks unless the owner sets it by hand. */
function ProgressField({ goal }: { goal: GoalWithProgress }) {
  const [manual, setManual] = useState(goal.progressManual != null);
  const [value, setValue] = useState(goal.progress);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-xs text-text-muted">Progress</legend>
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" name="progressMode" value="tasks" checked={!manual} onChange={() => setManual(false)} className="accent-[var(--cc-accent)]" />
        From linked tasks ({goal.doneCount} of {goal.taskCount} done)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="radio" name="progressMode" value="manual" checked={manual} onChange={() => setManual(true)} className="accent-[var(--cc-accent)]" />
        Set by hand
      </label>
      {manual && (
        <div className="flex items-center gap-3 pl-6">
          <input
            type="range"
            name="progressManual"
            min={0}
            max={100}
            step={5}
            value={value}
            aria-label="Progress set by hand"
            onChange={(e) => setValue(Number(e.currentTarget.value))}
            className="flex-1 accent-[var(--cc-accent)]"
          />
          <span className="w-10 text-right text-sm tabular-nums">{value}%</span>
        </div>
      )}
    </fieldset>
  );
}

/** Create a goal (no `goal`) or edit one. Deleting is offered here, not on the card. */
export function GoalForm({
  goal,
  defaultHorizon = "short",
  today,
  onDelete,
}: {
  goal?: GoalWithProgress;
  defaultHorizon?: Goal["horizon"];
  today: string;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(form: FormData) {
    const values = {
      title: String(form.get("title")),
      description: str(form.get("description")),
      horizon: form.get("horizon") as Goal["horizon"],
      targetDate: str(form.get("targetDate")),
    };
    start(async () => {
      try {
        if (goal)
          await updateGoalAction(goal.id, {
            ...values,
            status: form.get("status") as Goal["status"],
            progressManual: form.get("progressMode") === "manual" ? Number(form.get("progressManual")) : null,
          });
        else await createGoalAction(values);
        setOpen(false);
        setError(null);
      } catch {
        setError("A title is required.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={goal ? "ghost" : "default"} aria-label={goal ? `Edit goal "${goal.title}"` : undefined}>
          {!goal && <PlusIcon aria-hidden="true" />}
          {goal ? "Edit" : "New goal"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{goal ? "Edit goal" : "New goal"}</DialogTitle>
        </DialogHeader>
        <form action={submit} className="grid gap-3">
          <Label className="grid gap-1 text-xs text-text-muted">
            Title
            <Input name="title" defaultValue={goal?.title} required maxLength={200} />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Description
            <Textarea name="description" defaultValue={goal?.description ?? ""} rows={3} />
          </Label>
          <HorizonFields goal={goal} defaultHorizon={defaultHorizon} today={today} />
          {goal && (
            <>
              <Label className="grid gap-1 text-xs text-text-muted">
                Status
                <select name="status" defaultValue={goal.status} className={selectCls}>
                  <option value="active">Active</option>
                  <option value="done">Done</option>
                  <option value="dropped">Dropped</option>
                </select>
              </Label>
              <ProgressField goal={goal} />
            </>
          )}
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            {goal && onDelete && (
              <Button
                type="button"
                variant="ghost"
                className="text-danger sm:mr-auto"
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                Delete goal
              </Button>
            )}
            <Button type="submit" disabled={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
