"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { EllipsisIcon, ListChecksIcon, PlayIcon, SquareIcon } from "lucide-react";
import type { TaskView } from "@/server/tasks/view";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { todayKL } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { fmtClock, fmtMin } from "@/lib/format";
import { dueClass } from "@/lib/due";
import { progressOf } from "@/lib/progress";
import { spanLabel, spanState } from "@/lib/span";
import { AfterStop, clearAfterStop, useAfterStop } from "./AfterStop";
import { ExtendItems } from "./DurationDialog";
import { EstimateField } from "./EstimateField";
import { StopQuestion } from "./StopQuestion";
import { TaskChoices } from "./TaskChoices";
import { DayButton, DayItems } from "./TaskDay";
import { openTaskDialog } from "./taskDialog";
import type { Option } from "./TaskEditDialog";
import { TaskProgress } from "./TaskProgress";
import { TaskSteps } from "./TaskSteps";
import { useTaskActions } from "./useTaskActions";

export const PRIORITY = { 1: "High", 2: "Med", 3: "Low" } as const;

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <span suppressHydrationWarning className="font-mono text-xs text-brand tabular-nums">{fmtClock(s)}</span>;
}

const rowCls = "rounded-md border border-border bg-surface px-3 py-2 backdrop-blur-md";

/** A value on the row that can be clicked to change it. */
const valueCls = "cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring/50 pointer-coarse:min-h-7 pointer-coarse:leading-7";

export function TaskRow({ task, goals, planItems, projects, showSchedule, choices }: { task: TaskView; goals: Option[]; planItems: Option[]; projects: Option[]; showSchedule?: boolean; choices?: boolean }) {
  const [estimating, setEstimating] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const { ask, error, busy, removal, move, extend, setDone, toggleTimer, remove, closeQuestion } = useTaskActions(task);
  const afterStop = useAfterStop(task.id);
  const startButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const stepsId = useId();
  const wantsEstimate = useRef(false);
  const dayButton = useRef<HTMLButtonElement>(null);
  const estimateButton = useRef<HTMLButtonElement>(null);
  const estimateField = useRef<HTMLInputElement>(null);

  /** A menu item is gone by the time a dialog closes, so from a menu focus goes back to the "…" button. */
  const openDialog = (kind: "time" | "duration" | "day", opener: HTMLElement | null = moreButton.current) => openTaskDialog({ kind, task, opener });

  const done = task.status === "done";
  const running = task.timerStartedAt != null;
  const today = todayKL();
  const project = projects.find((p) => p.id === task.projectId);
  const span = done ? null : spanLabel(spanState(task, today));
  const timeInBar = progressOf(task).kind === "time";
  const day = [span, showSchedule && task.scheduledFor && (task.scheduledFor === today ? "today" : task.scheduledFor)].filter(Boolean).join(" · ");

  if (removal.state !== "idle") {
    return (
      <li className={cn(rowCls, "flex items-center gap-3 text-sm text-text-muted")}>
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
    <li data-task-row="" className={cn(rowCls, "has-[[data-task-toggle]:focus-visible]:border-brand", busy && "opacity-60")}>
      <div className="flex items-center gap-3">
        <Checkbox
          data-task-toggle=""
          checked={done}
          aria-label={done ? `Mark "${task.title}" not done` : `Mark "${task.title}" done`}
          onCheckedChange={(v) => setDone(!!v)}
        />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm break-words sm:truncate", done && "text-text-muted line-through")}>{task.title}</p>
          <p className="text-xs text-text-muted pointer-coarse:leading-7">
            {task.priority === 1 ? <span className="hud-pill text-brand shadow-glow">High</span> : PRIORITY[task.priority as 2 | 3]}
            {(estimating || task.estimateMin != null) && " · "}
            {estimating ? (
              <EstimateField
                task={task}
                inputRef={estimateField}
                onClose={(refocus) => {
                  setEstimating(false);
                  if (refocus) setTimeout(() => ((refocus.estimate !== null && estimateButton.current) || moreButton.current)?.focus());
                }}
              />
            ) : (
              task.estimateMin != null && (
                <button ref={estimateButton} type="button" className={valueCls} aria-label={`est ${fmtMin(task.estimateMin)}, change the estimate of "${task.title}"`} onClick={() => setEstimating(true)}>
                  est {fmtMin(task.estimateMin)}
                </button>
              )
            )}
            {/* The time bar already says it. */}
            {task.totalMin > 0 && !timeInBar && (
              <>
                {" · "}
                <button type="button" className={valueCls} aria-label={`${fmtMin(task.totalMin)} logged, open the time log of "${task.title}"`} onClick={(e) => openDialog("time", e.currentTarget)}>
                  {fmtMin(task.totalMin)} logged
                </button>
              </>
            )}
            {task.todayMin > 0 && ` · ${fmtMin(task.todayMin)} today`}
            {day && " · "}
            {day &&
              (done ? (
                day
              ) : (
                <DayButton buttonRef={dayButton} text={day} className={valueCls} task={task} onMove={move} onPick={() => openDialog("day", dayButton.current)} />
              ))}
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
            {task.dueDate && (
              <span className={done ? "" : dueClass(task.dueDate, today, 2)}>
                {" "}· due {task.dueDate}
                {!done && task.dueDate < today && " (overdue)"}
              </span>
            )}
          </p>
          <TaskProgress task={task} timeCls={valueCls} onTime={(from) => openDialog("time", from)} />
        </div>
        <div className="touch-targets flex shrink-0 items-center gap-1">
          {running && (
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="animate-ping-dot size-1.5 rounded-full bg-success" />
              <Elapsed since={task.timerStartedAt!} />
            </span>
          )}
          {!done && (
            <Button
              ref={startButton}
              size="sm"
              variant="ghost"
              onClick={toggleTimer}
            >
              {running ? <SquareIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
              {/* Phones show the icon only; the word stays for screen readers. */}
              <span className="max-sm:sr-only">{running ? "Stop" : "Start"}</span>
            </Button>
          )}
          <Button size="icon-sm" variant="ghost" aria-expanded={showSteps} aria-controls={showSteps ? stepsId : undefined} aria-label={`Steps for "${task.title}"`} onClick={() => setShowSteps(!showSteps)}>
            <ListChecksIcon />
          </Button>
          {/* Not modal: the Edit item opens a dialog, and a modal menu would leave the page inert. */}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button ref={moreButton} data-task-more={task.id} autoFocus={removal.restored} size="icon-sm" variant="ghost" aria-label={`More actions for "${task.title}"`}>
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-auto"
              // The estimate field opens only now: a closing menu can still take focus, which would close the field.
              onCloseAutoFocus={(e) => {
                if (!wantsEstimate.current) return;
                wantsEstimate.current = false;
                e.preventDefault();
                // Already open, with an error: it only needs focus.
                if (estimating) estimateField.current?.focus();
                else setEstimating(true);
              }}
            >
              {!done && (
                <>
                  <DropdownMenuLabel>Day</DropdownMenuLabel>
                  <DayItems task={task} onMove={move} onPick={() => openDialog("day")} />
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => openDialog("duration")}>Duration…</DropdownMenuItem>
                  <ExtendItems task={task} onExtend={extend} />
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onSelect={() => (wantsEstimate.current = true)}>{task.estimateMin == null ? "Add estimate" : "Change estimate"}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openDialog("time")}>Time…</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openTaskDialog({ kind: "edit", task, goals, planItems, projects, opener: moreButton.current })}>Edit…</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openTaskDialog({ kind: "note", task, day: todayKL(), projects, opener: moreButton.current })}>Add a learning or result…</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={remove}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {choices && !done && <TaskChoices task={task} onMove={move} onPick={(opener) => openDialog("day", opener)} onExtend={extend} />}
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
      {afterStop && (
        <AfterStop
          task={task}
          stop={afterStop}
          onClose={() => {
            startButton.current?.focus();
            clearAfterStop(task.id);
          }}
        />
      )}
      {showSteps && <TaskSteps task={task} id={stepsId} />}
      {ask && (
        <StopQuestion
          title={ask.title}
          startedAt={ask.startedAt}
          open
          returnTo={moreButton}
          onOpenChange={(o) => !o && closeQuestion()}
          onAnswer={async (stop) => {
            const message = await ask.answer(stop);
            if (message) throw new Error(message);
          }}
        />
      )}
    </li>
  );
}
