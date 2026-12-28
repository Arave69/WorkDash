"use client";

import { useState } from "react";
import { NotebookPenIcon } from "lucide-react";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { useHeldClose } from "@/components/tasks/useHeldClose";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { TaskView } from "@/server/tasks/view";
import { NoteForm } from "./NoteForm";

type Props = {
  day: string;
  projects: Option[];
  task?: TaskView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus?: (e: Event) => void;
  trigger?: React.ReactNode;
};

export function NoteDialog({ day, projects, task, open, onOpenChange, onCloseAutoFocus, trigger }: Props) {
  const held = useHeldClose(onOpenChange);
  // An email task's project is not taken over: the note could reach Claude.
  const fromEmail = task?.source === "email";
  return (
    <Dialog open={open} onOpenChange={held.onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        {...held.contentProps}
        className="touch-targets max-h-[85dvh] overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
        // A click beside the dialog would drop what is half typed.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Add a learning or result</DialogTitle>
          {task && <DialogDescription className="wrap-anywhere">{task.title}</DialogDescription>}
        </DialogHeader>
        {fromEmail && <p className="text-xs text-text-muted">This task came from email. Choose a project only if the note may be kept there.</p>}
        <NoteForm day={day} projects={projects} projectId={fromEmail ? null : task?.projectId} taskId={task?.id} hold={held.hold} />
        {held.status}
      </DialogContent>
    </Dialog>
  );
}

/** The same form without a task, for Today. */
export function NoteButton({ day, projects }: { day: string; projects: Option[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="hud-strip touch-targets flex shrink-0 items-center px-2">
      <NoteDialog
        day={day}
        projects={projects}
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button size="sm" variant="ghost" className="pointer-coarse:min-w-11">
            <NotebookPenIcon aria-hidden="true" />
            <span className="max-sm:sr-only">Add a learning or result</span>
          </Button>
        }
      />
    </div>
  );
}
