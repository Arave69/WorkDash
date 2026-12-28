"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NoteDialog } from "@/components/day/NoteDialog";
import { DurationDialog } from "./DurationDialog";
import { clearTaskDialog, closeTaskDialog, getTaskDialog, keepFocus, watchTaskDialog } from "./taskDialog";
import { PickDayDialog } from "./TaskDay";
import { TaskEditDialog } from "./TaskEditDialog";
import { TimeLogDialog } from "./TimeLogDialog";

/** Renders the open task dialog. Mounted once, in the dashboard layout. */
export function TaskDialogs() {
  const d = useSyncExternalStore(watchTaskDialog, getTaskDialog, () => null);
  const path = usePathname();
  const search = useSearchParams().toString();
  // Runs on leaving a page and on unmount. A save reloads the page's data but keeps its address.
  useEffect(() => clearTaskDialog, [path, search]);
  if (!d) return null;
  const props = {
    task: d.task,
    open: d.open,
    onOpenChange: (open: boolean) => !open && closeTaskDialog(d.seq),
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      // Cleared by a page change: focus must not go looking for the old page's buttons.
      if (getTaskDialog()) keepFocus(d.task.id, d.opener);
    },
  };
  // Keyed, so that each opening starts fresh.
  if (d.kind === "edit") return <TaskEditDialog key={d.seq} {...props} goals={d.goals} planItems={d.planItems} projects={d.projects} />;
  if (d.kind === "time") return <TimeLogDialog key={d.seq} {...props} day={d.day} onSaved={d.onSaved} />;
  if (d.kind === "duration") return <DurationDialog key={d.seq} {...props} />;
  if (d.kind === "note") return <NoteDialog key={d.seq} {...props} day={d.day} projects={d.projects} />;
  return <PickDayDialog key={d.seq} {...props} />;
}
