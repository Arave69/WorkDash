"use client";

import { useEffect, useState, useTransition } from "react";
import type { Task } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { deleteTaskAction, setTaskStatusAction, startTimerAction, stopTimerAction, updateTaskAction } from "@/server/tasks/actions";
import { todayKL } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { fmtMin } from "@/lib/format";
import { dueClass } from "@/lib/due";
import { TaskEditDialog, type Option } from "./TaskEditDialog";

export const PRIORITY = { 1: "High", 2: "Med", 3: "Low" } as const;

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <span className="font-mono text-xs text-brand tabular-nums">
      {String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

export function TaskRow({ task, goals, planItems, showSchedule }: { task: Task; goals: Option[]; planItems: Option[]; showSchedule?: boolean }) {
  const [pending, start] = useTransition();
  const done = task.status === "done";
  const running = task.timerStartedAt != null;
  const today = todayKL();

  return (
    // Narrow screens: title takes the row, actions wrap to a line under it. From sm up: one row.
    <li className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-surface px-3 py-2 backdrop-blur-md", pending && "opacity-60")}>
      <Checkbox
        checked={done}
        aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
        onCheckedChange={(v) => start(() => setTaskStatusAction(task.id, v ? "done" : "todo"))}
      />
      <div className="min-w-0 flex-1 basis-[calc(100%-1.75rem)] sm:basis-0">
        <p className={cn("text-sm break-words sm:truncate", done && "text-text-muted line-through")}>{task.title}</p>
        <p className="text-xs text-text-muted">
          {PRIORITY[task.priority as 1 | 2 | 3]}
          {task.estimateMin != null && ` · est ${fmtMin(task.estimateMin)}`}
          {task.actualMin > 0 && ` · actual ${fmtMin(task.actualMin)}`}
          {task.status === "in_progress" && " · in progress"}
          {task.source === "email" && " · from email"}
          {showSchedule && task.scheduledFor && ` · ${task.scheduledFor === today ? "today" : task.scheduledFor}`}
          {task.dueDate && (
            <span className={done ? "" : dueClass(task.dueDate, today, 2)}>
              {" "}· due {task.dueDate}
              {!done && task.dueDate < today && " (overdue)"}
            </span>
          )}
        </p>
      </div>
      <div className="touch-targets flex w-full flex-wrap items-center gap-1 pl-5 sm:w-auto sm:pl-0">
      {running && <Elapsed since={task.timerStartedAt!} />}
      {!done && (
        <Button size="sm" variant="ghost" onClick={() => start(() => (running ? stopTimerAction(task.id) : startTimerAction(task.id)))}>
          {running ? "Stop" : "Start"}
        </Button>
      )}
      {showSchedule && !done && task.scheduledFor !== today && (
        <Button size="sm" variant="ghost" onClick={() => start(() => updateTaskAction(task.id, { scheduledFor: today }))}>
          Today
        </Button>
      )}
      <TaskEditDialog task={task} goals={goals} planItems={planItems} />
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Delete "${task.title}"`}
        onClick={() => confirm(`Delete "${task.title}"?`) && start(() => deleteTaskAction(task.id))}
      >
        Delete
      </Button>
      </div>
    </li>
  );
}
