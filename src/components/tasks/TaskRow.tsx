"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { EllipsisIcon, PlayIcon, SquareIcon } from "lucide-react";
import type { Task } from "@/server/db/schema";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useUndoable } from "@/lib/useUndoable";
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

const rowCls = "flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 backdrop-blur-md";

export function TaskRow({ task, goals, planItems, projects, showSchedule }: { task: Task; goals: Option[]; planItems: Option[]; projects: Option[]; showSchedule?: boolean }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const removal = useUndoable(async () => {
    // Throwing brings the row back: the task was not deleted.
    if (!(await deleteTaskAction(task.id)).ok) throw new Error("Not deleted");
  });
  const done = task.status === "done";
  const running = task.timerStartedAt != null;
  const today = todayKL();
  const project = projects.find((p) => p.id === task.projectId);

  if (removal.state !== "idle") {
    return (
      <li className={cn(rowCls, "text-sm text-text-muted")}>
        <span role="status" className="min-w-0 flex-1 truncate">
          Deleted &ldquo;{task.title}&rdquo;.
        </span>
        {removal.state === "armed" && (
          <Button size="sm" variant="ghost" autoFocus aria-label={`Undo delete of "${task.title}"`} onClick={removal.undo}>
            Undo
          </Button>
        )}
      </li>
    );
  }

  return (
    // Checkbox, title, then the one frequent action (Start/Stop); the rest sit in the "…" menu.
    <li data-task-row="" className={cn(rowCls, "has-[[data-task-toggle]:focus-visible]:border-brand", pending && "opacity-60")}>
      <Checkbox
        data-task-toggle=""
        checked={done}
        aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
        onCheckedChange={(v) => start(async () => void (await setTaskStatusAction(task.id, v ? "done" : "todo")))}
      />
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm break-words sm:truncate", done && "text-text-muted line-through")}>{task.title}</p>
        <p className="text-xs text-text-muted">
          {task.priority === 1 ? <span className="hud-pill text-brand shadow-glow">High</span> : PRIORITY[task.priority as 2 | 3]}
          {task.estimateMin != null && ` · est ${fmtMin(task.estimateMin)}`}
          {task.actualMin > 0 && ` · actual ${fmtMin(task.actualMin)}`}
          {task.status === "in_progress" && " · in progress"}
          {task.source === "email" && " · from email"}
          {project && (
            <>
              {" · "}
              <Link href={`/projects/${project.id}`} className="text-brand underline-offset-2 hover:underline">
                {project.title}
              </Link>
            </>
          )}
          {showSchedule && task.scheduledFor && ` · ${task.scheduledFor === today ? "today" : task.scheduledFor}`}
          {task.dueDate && (
            <span className={done ? "" : dueClass(task.dueDate, today, 2)}>
              {" "}· due {task.dueDate}
              {!done && task.dueDate < today && " (overdue)"}
            </span>
          )}
        </p>
      </div>
      <div className="touch-targets flex shrink-0 items-center gap-1">
        {running && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="animate-ping-dot size-1.5 rounded-full bg-success" />
            <Elapsed since={task.timerStartedAt!} />
          </span>
        )}
        {!done && (
          <Button size="sm" variant="ghost" onClick={() => start(async () => void (await (running ? stopTimerAction(task.id) : startTimerAction(task.id))))}>
            {running ? <SquareIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
            {/* Phones show the icon only; the word stays for screen readers. */}
            <span className="max-sm:sr-only">{running ? "Stop" : "Start"}</span>
          </Button>
        )}
        {/* Not modal: the Edit item opens a dialog, and a modal menu would leave the page inert. */}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button autoFocus={removal.restored} size="icon-sm" variant="ghost" aria-label={`More actions for "${task.title}"`}>
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            {showSchedule && !done && task.scheduledFor !== today && (
              <DropdownMenuItem onSelect={() => start(() => updateTaskAction(task.id, { scheduledFor: today }))}>Move to today</DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setEditing(true)}>Edit…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={removal.arm}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <TaskEditDialog task={task} goals={goals} planItems={planItems} projects={projects} open={editing} onOpenChange={setEditing} />
      </div>
    </li>
  );
}
