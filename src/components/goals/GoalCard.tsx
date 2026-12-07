"use client";

import type { Task } from "@/server/db/schema";
import type { GoalWithProgress } from "@/server/goals/service";
import { Button } from "@/components/ui/button";
import { deleteGoalAction, unlinkTaskAction } from "@/server/goals/actions";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { dueClass } from "@/lib/due";
import { useUndoable } from "@/lib/useUndoable";
import { cn } from "@/lib/utils";
import { GoalForm } from "./GoalForm";

const STATUS_LABEL = { done: "Done", dropped: "Dropped" } as const;

function LinkedTask({ task }: { task: Task }) {
  const unlink = useUndoable(() => unlinkTaskAction(task.id));
  const done = task.status === "done";
  return (
    <li className="flex items-center gap-2 text-sm">
      {unlink.state === "idle" ? (
        <>
          <span className={cn("min-w-0 flex-1 truncate", done && "text-text-muted line-through")}>{task.title}</span>
          <button autoFocus={unlink.restored} className="text-xs text-text-muted hover:text-text" aria-label={`Unlink "${task.title}" from this goal`} onClick={unlink.arm}>
            Unlink
          </button>
        </>
      ) : (
        <>
          <span role="status" className="min-w-0 flex-1 truncate text-text-muted">
            Unlinked &ldquo;{task.title}&rdquo;.
          </span>
          {unlink.state === "armed" && (
            <button autoFocus className="text-xs text-brand hover:underline" aria-label={`Undo unlink of "${task.title}"`} onClick={unlink.undo}>
              Undo
            </button>
          )}
        </>
      )}
    </li>
  );
}

/** Read-mostly card: status, manual progress and delete live in the Edit dialog. */
export function GoalCard({ goal, tasks, today }: { goal: GoalWithProgress; tasks: Task[]; today: string }) {
  const removal = useUndoable(() => deleteGoalAction(goal.id));
  const active = goal.status === "active";
  const manual = goal.progressManual != null;

  if (removal.state !== "idle") {
    return (
      <article className="hud-panel flex items-center gap-3 p-4 text-sm text-text-muted">
        <span role="status" className="min-w-0 flex-1">
          Deleted goal &ldquo;{goal.title}&rdquo;. Its tasks are kept.
        </span>
        {removal.state === "armed" && (
          <Button size="sm" variant="ghost" autoFocus aria-label={`Undo delete of goal "${goal.title}"`} onClick={removal.undo}>
            Undo
          </Button>
        )}
      </article>
    );
  }

  return (
    <article className="hud-panel hud-lift space-y-3 p-4">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 break-words">
          <h2 className={cn("font-medium", !active && "text-text-muted line-through")}>{goal.title}</h2>
          {(!active || goal.targetDate) && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
              {!active && <span className={cn("hud-pill", goal.status === "done" ? "text-success" : "text-text-muted")}>{STATUS_LABEL[goal.status as "done" | "dropped"]}</span>}
              {goal.targetDate && <span className={active ? dueClass(goal.targetDate, today) : ""}>Target {goal.targetDate}</span>}
            </p>
          )}
        </div>
        <div className="touch-targets shrink-0">
          <GoalForm goal={goal} today={today} onDelete={removal.arm} />
        </div>
      </header>

      {goal.description && <p className="text-sm text-text-muted">{goal.description}</p>}

      <div className="space-y-1">
        <p className="text-xs text-text-muted tabular-nums">
          {goal.progress}% · {manual ? "set by hand" : `${goal.doneCount} of ${goal.taskCount} tasks done`}
        </p>
        <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-valuenow={goal.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${goal.title} progress`}>
          <div className="h-2 w-full origin-left rounded-full bg-brand transition-transform duration-500 ease-out" style={{ transform: `scaleX(${goal.progress / 100})` }} />
        </div>
      </div>

      {tasks.length > 0 && (
        <ul className="space-y-1">
          {tasks.map((t) => (
            <LinkedTask key={t.id} task={t} />
          ))}
        </ul>
      )}
      {active && <QuickAdd scheduleToday={false} goalId={goal.id} placeholder="Add a task to this goal…" />}
    </article>
  );
}
