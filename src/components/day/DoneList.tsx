"use client";

import { Entry } from "@/components/tasks/TimeLogDialog";
import { stepError } from "@/components/tasks/stepError";
import { keepFocus, openTaskDialog } from "@/components/tasks/taskDialog";
import { Button } from "@/components/ui/button";
import { fmtMin } from "@/lib/format";
import type { DoneItem } from "@/server/day/log";
import { deleteLogAction, updateLogAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";

type Item = Omit<DoneItem, "task"> & { task: TaskView | null };

/** A change can take the line off this day, so focus needs a home. */
async function save(change: Promise<string | null>) {
  const message = await stepError(change);
  if (message === null) keepFocus("");
  return message;
}

export function DoneList({ day, items }: { day: string; items: Item[] }) {
  if (!items.length) return <p className="text-sm text-text-muted">No finished tasks, steps or time on this day.</p>;
  return (
    <ul className="space-y-2">
      {items.map(({ task, title, projectName, finished, minutes, steps, logs }) => (
        <li key={task?.id ?? logs[0].id} className="touch-targets space-y-1 rounded-md border border-border p-2">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm">{title}</p>
              <p className="break-words text-xs text-text-muted">{[finished && "finished", !task && "deleted task", projectName].filter(Boolean).join(" · ")}</p>
            </div>
            {task ? (
              <Button
                size="sm"
                variant="ghost"
                className="tabular-nums pointer-coarse:min-w-11"
                aria-label={`${fmtMin(minutes)} on this day, open the time log of "${title}"`}
                onClick={(e) => openTaskDialog({ kind: "time", task, day, opener: e.currentTarget })}
              >
                {fmtMin(minutes)}
              </Button>
            ) : (
              <span className="text-sm tabular-nums">{fmtMin(minutes)}</span>
            )}
          </div>
          {steps.length > 0 && (
            <ul aria-label={`Steps done on "${title}"`} className="list-disc pl-5 text-xs text-text-muted">
              {steps.map((s, i) => (
                <li key={i} className="break-words">
                  {s}
                </li>
              ))}
            </ul>
          )}
          {!task && (
            <ul aria-label={`Time entries of "${title}"`} className="space-y-2">
              {logs.map((r) => (
                <Entry key={r.id} row={r} title={title} onSave={(patch) => save(updateLogAction(r.id, patch))} onDelete={() => save(deleteLogAction(r.id).then(() => null))} />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
