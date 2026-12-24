"use client";

import { useSyncExternalStore } from "react";
import { DurationDialog } from "./DurationDialog";
import { closeTaskDialog, getTaskDialog, keepFocus, watchTaskDialog } from "./taskDialog";
import { PickDayDialog } from "./TaskDay";
import { TaskEditDialog } from "./TaskEditDialog";
import { TimeLogDialog } from "./TimeLogDialog";

/** Renders the open task dialog. Mounted once, in the dashboard layout. */
export function TaskDialogs() {
  const d = useSyncExternalStore(watchTaskDialog, getTaskDialog, () => null);
  if (!d) return null;
  const props = {
    task: d.task,
    open: d.open,
    onOpenChange: (open: boolean) => !open && closeTaskDialog(d.seq),
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      keepFocus(d.task.id, d.opener);
    },
  };
  // Keyed, so that each opening starts fresh.
  if (d.kind === "edit") return <TaskEditDialog key={d.seq} {...props} goals={d.goals} planItems={d.planItems} projects={d.projects} />;
  if (d.kind === "time") return <TimeLogDialog key={d.seq} {...props} onSaved={d.onSaved} />;
  if (d.kind === "duration") return <DurationDialog key={d.seq} {...props} />;
  return <PickDayDialog key={d.seq} {...props} />;
}
