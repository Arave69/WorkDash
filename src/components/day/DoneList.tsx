"use client";

import { useState } from "react";
import { Entry } from "@/components/tasks/TimeLogDialog";
import { stepError } from "@/components/tasks/stepError";
import { keepFocus, openTaskDialog } from "@/components/tasks/taskDialog";
import { Button } from "@/components/ui/button";
import { fmtMin } from "@/lib/format";
import { useUndoable } from "@/lib/useUndoable";
import type { WorkLog } from "@/server/db/schema";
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

/** A deleted task has no "Add time" to bring an entry back, so its delete can be undone. */
function DeletedTaskEntry({ row, title }: { row: WorkLog; title: string }) {
  const [error, setError] = useState<string | null>(null);
  const removal = useUndoable(async () => {
    const message = await save(deleteLogAction(row.id).then(() => null));
    setError(message);
    // A refusal brings the entry back.
    if (message !== null) throw new Error(message);
  });

  // The form is gone while the delete waits, so it cannot save on blur.
  if (removal.state !== "idle")
    return (
      <li className="flex items-center gap-2 text-sm text-text-muted">
        <span role="status" className="min-w-0 flex-1 truncate">
          Deleted.
        </span>
        {removal.state === "armed" && (
          <Button size="sm" variant="ghost" autoFocus aria-label={`Undo delete of ${row.minutes} minutes on ${row.day} of "${title}"`} onClick={removal.undo}>
            Undo
          </Button>
        )}
      </li>
    );

  return (
    <Entry
      row={row}
      title={title}
      initialError={error}
      focusDelete={removal.restored}
      onSave={(patch) => save(updateLogAction(row.id, patch))}
      onDelete={async () => {
        setError(null);
        removal.arm();
        return null;
      }}
    />
  );
}

export function DoneList({ day, items }: { day: string; items: Item[] }) {
  if (!items.length) return <p className="text-sm text-text-muted">No finished tasks, steps or time on this day.</p>;
  return (
    <ul className="space-y-2">
      {items.map(({ task, title, projectName, finished, minutes, steps, logs }) => (
        <li key={task?.id ?? JSON.stringify([title, logs[0].projectId, projectName])} className="touch-targets space-y-1 rounded-md border border-border p-2">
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
                <DeletedTaskEntry key={r.id} row={r} title={title} />
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
