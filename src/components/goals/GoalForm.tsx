"use client";

import { useState, useTransition } from "react";
import type { Goal } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createGoalAction, updateGoalAction } from "@/server/goals/actions";

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

/** Create a goal (no `goal`) or edit one. */
export function GoalForm({ goal, defaultHorizon = "short" }: { goal?: Goal; defaultHorizon?: Goal["horizon"] }) {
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
        <Button size="sm" variant={goal ? "ghost" : "default"}>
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
          <div className="grid grid-cols-2 gap-3">
            <Label className="grid gap-1 text-xs text-text-muted">
              Horizon
              <select name="horizon" defaultValue={goal?.horizon ?? defaultHorizon} className={selectCls}>
                <option value="short">Short-term</option>
                <option value="long">Long-term</option>
              </select>
            </Label>
            <Label className="grid gap-1 text-xs text-text-muted">
              Target date
              <Input type="date" name="targetDate" defaultValue={goal?.targetDate ?? ""} />
            </Label>
          </div>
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
