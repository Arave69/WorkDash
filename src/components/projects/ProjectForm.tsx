"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Project } from "@/server/db/schema";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { withCurrent } from "@/lib/changed";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProjectAction, updateProjectAction } from "@/server/projects/actions";
import { PROJECT_STATUSES, STATUS_LABEL } from "@/server/projects/schemas";

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

/** Create a project, or edit `project`. Create navigates to the new detail page. */
export function ProjectForm({ project, goals, trigger }: { project?: Project; goals: Option[]; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit(form: FormData) {
    const values = {
      name: String(form.get("name")),
      summary: str(form.get("summary")),
      context: str(form.get("context")),
      status: form.get("status") as Project["status"],
      startDate: str(form.get("startDate")),
      endDate: str(form.get("endDate")),
      targetDate: str(form.get("targetDate")),
      goalId: str(form.get("goalId")),
      isPersonal: form.get("isPersonal") !== null,
    };
    start(async () => {
      try {
        if (project) await updateProjectAction(project.id, values);
        else {
          const { id } = await createProjectAction(values);
          router.push(`/projects/${id}`);
        }
        setOpen(false);
        setError(null);
      } catch {
        setError("Could not save. Check the name and dates, then try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant={project ? "ghost" : "default"}>
            {!project && <PlusIcon aria-hidden="true" />}
            {project ? "Edit" : "New project"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
        </DialogHeader>
        {/* onSubmit, not action: a form action resets the fields, losing typed values on a failed save. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(new FormData(e.currentTarget));
          }}
          className="grid gap-3"
        >
          <Label className="grid gap-1 text-xs text-text-muted">
            Name
            <Input name="name" defaultValue={project?.name} required maxLength={200} />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Summary
            <Textarea name="summary" defaultValue={project?.summary ?? ""} rows={2} maxLength={5000} />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Context
            <Input name="context" defaultValue={project?.context ?? ""} maxLength={200} placeholder="Work, personal, course..." />
          </Label>
          <div className="grid grid-cols-2 gap-3">
            <Label className="grid gap-1 text-xs text-text-muted">
              Status
              <select name="status" defaultValue={project?.status ?? "in_progress"} className={selectCls}>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </Label>
            <Label className="grid gap-1 text-xs text-text-muted">
              Goal
              <select name="goalId" defaultValue={project?.goalId ?? ""} className={selectCls}>
                <option value="">None</option>
                {withCurrent(goals, project?.goalId ?? null).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </Label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Label className="grid gap-1 text-xs text-text-muted">
              Start date
              <Input type="date" name="startDate" defaultValue={project?.startDate ?? ""} />
            </Label>
            <Label className="grid gap-1 text-xs text-text-muted">
              End date
              <Input type="date" name="endDate" defaultValue={project?.endDate ?? ""} />
            </Label>
            <Label className="grid gap-1 text-xs text-text-muted">
              Target date
              <Input type="date" name="targetDate" defaultValue={project?.targetDate ?? ""} />
            </Label>
          </div>
          <Label className="flex items-center gap-2 text-xs font-normal text-text-muted pointer-coarse:min-h-11">
            <Checkbox name="isPersonal" defaultChecked={project?.isPersonal} />
            Personal project
          </Label>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
