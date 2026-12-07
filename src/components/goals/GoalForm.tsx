"use client";

import { useState, useTransition } from "react";
import type { Goal } from "@/server/db/schema";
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

/** Create a goal (no `goal`) or edit one. */
export function GoalForm({ goal, defaultHorizon = "short", today }: { goal?: Goal; defaultHorizon?: Goal["horizon"]; today: string }) {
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
        if (goal) await updateGoalAction(goal.id, values);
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
