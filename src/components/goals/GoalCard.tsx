"use client";

import { useState, useTransition } from "react";
import type { Task } from "@/server/db/schema";
import type { GoalWithProgress } from "@/server/goals/service";
import { Button } from "@/components/ui/button";
import { deleteGoalAction, unlinkTaskAction, updateGoalAction } from "@/server/goals/actions";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { dueClass } from "@/lib/due";
import { cn } from "@/lib/utils";
import { GoalForm } from "./GoalForm";

export function GoalCard({ goal, tasks, today }: { goal: GoalWithProgress; tasks: Task[]; today: string }) {
  const [pending, start] = useTransition();
  const manual = goal.progressManual != null;
  // Controlled slider that follows the saved progress (e.g. after "Use tasks").
  const [slider, setSlider] = useState(goal.progress);
  const [savedProgress, setSavedProgress] = useState(goal.progress);
  if (goal.progress !== savedProgress) {
    setSavedProgress(goal.progress);
    setSlider(goal.progress);
  }
  const commitSlider = (v: number) => {
    if (v !== goal.progress) start(() => updateGoalAction(goal.id, { progressManual: v }));
  };

  return (
    <article className={cn("space-y-3 hud-panel p-4", pending && "opacity-60")}>
      {/* Narrow screens: title on its own line, controls below it. From sm up: one row. */}
      <header className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-full break-words sm:basis-0">
          <h2 className={cn("font-medium", goal.status !== "active" && "text-text-muted line-through")}>{goal.title}</h2>
          {goal.targetDate && <p className={cn("text-xs", dueClass(goal.targetDate, today))}>Target {goal.targetDate}</p>}
        </div>
        <div className="touch-targets flex items-center gap-2">
        <select
          aria-label={`Status of "${goal.title}"`}
          value={goal.status}
          onChange={(e) => start(() => updateGoalAction(goal.id, { status: e.target.value as GoalWithProgress["status"] }))}
          className="h-8 rounded-md border border-input bg-surface-2 px-2 text-xs"
        >
          <option value="active">Active</option>
          <option value="done">Done</option>
          <option value="dropped">Dropped</option>
        </select>
        <GoalForm goal={goal} today={today} />
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Delete goal "${goal.title}"`}
          onClick={() => confirm(`Delete goal "${goal.title}"? Its tasks are kept.`) && start(() => deleteGoalAction(goal.id))}
        >
          Delete
        </Button>
        </div>
      </header>

      {goal.description && <p className="text-sm text-text-muted">{goal.description}</p>}

      <div className="space-y-1">
        <div className="flex justify-between text-xs text-text-muted">
          <span>
            {goal.progress}% {manual ? "(manual)" : `· ${goal.doneCount}/${goal.taskCount} tasks`}
          </span>
          {manual && (
            <button className="text-brand hover:underline" onClick={() => start(() => updateGoalAction(goal.id, { progressManual: null }))}>
              Use tasks
            </button>
          )}
        </div>
        <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-valuenow={goal.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.title} progress`}>
          <div className="h-2 rounded-full bg-brand" style={{ width: `${goal.progress}%` }} />
        </div>
        <label className="flex items-center gap-2 text-xs text-text-muted">
          Set manually
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={slider}
            aria-label={`Set progress of "${goal.title}" manually`}
            onChange={(e) => setSlider(Number(e.currentTarget.value))}
            // Save only a real change: the keyup of the Tab that focuses the slider, or a click
            // that doesn't move it, must not freeze automatic progress into a manual value.
            onPointerUp={(e) => commitSlider(Number(e.currentTarget.value))}
            onKeyUp={(e) => commitSlider(Number(e.currentTarget.value))}
            className="flex-1 accent-[var(--cc-accent)]"
          />
        </label>
      </div>

      <ul className="space-y-1">
        {tasks.map((t) => (
          <li key={t.id} className="flex items-center gap-2 text-sm">
            <span className={cn("flex-1 truncate", t.status === "done" && "text-text-muted line-through")}>{t.title}</span>
            <button
              className="text-xs text-text-muted hover:text-text"
              aria-label={`Unlink "${t.title}" from this goal`}
              onClick={() => start(() => unlinkTaskAction(t.id))}
            >
              Unlink
            </button>
          </li>
        ))}
      </ul>
      {goal.status === "active" && <QuickAdd scheduleToday={false} goalId={goal.id} placeholder="Add a task to this goal…" />}
    </article>
  );
}
