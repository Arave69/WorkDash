"use client";

import { useState, useTransition } from "react";
import type { PlanItem } from "@/server/db/schema";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { withCurrent } from "@/lib/changed";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createPlanItemAction, updatePlanItemAction } from "@/server/growth/actions";
import { KIND_LABEL } from "@/server/growth/schemas";

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";
const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

/** Create an item of `kind`, or edit `item`. */
export function PlanItemForm({ kind, item, goals }: { kind: PlanItem["kind"]; item?: PlanItem; goals: Option[] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(form: FormData) {
    const values = {
      title: String(form.get("title")),
      description: str(form.get("description")),
      targetDate: str(form.get("targetDate")),
      url: str(form.get("url")),
      goalId: str(form.get("goalId")),
    };
    start(async () => {
      try {
        if (item) await updatePlanItemAction(item.id, values);
        else await createPlanItemAction({ kind, ...values });
        setOpen(false);
        setError(null);
      } catch {
        setError("Title is required and links must start with http:// or https://.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={item ? "ghost" : "default"}>
          {!item && <PlusIcon aria-hidden="true" />}
          {item ? "Edit" : `New ${KIND_LABEL[kind].toLowerCase()}`}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? `Edit ${KIND_LABEL[kind].toLowerCase()}` : `New ${KIND_LABEL[kind].toLowerCase()}`}</DialogTitle>
        </DialogHeader>
        <form action={submit} className="grid gap-3">
          <Label className="grid gap-1 text-xs text-text-muted">
            Title
            <Input name="title" defaultValue={item?.title} required maxLength={200} />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Description
            <Textarea name="description" defaultValue={item?.description ?? ""} rows={3} />
          </Label>
          <div className="grid grid-cols-2 gap-3">
            <Label className="grid gap-1 text-xs text-text-muted">
              Target date
              <Input type="date" name="targetDate" defaultValue={item?.targetDate ?? ""} />
            </Label>
            <Label className="grid gap-1 text-xs text-text-muted">
              Goal
              <select name="goalId" defaultValue={item?.goalId ?? ""} className={selectCls}>
                <option value="">None</option>
                {withCurrent(goals, item?.goalId ?? null).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </Label>
          </div>
          <Label className="grid gap-1 text-xs text-text-muted">
            Link
            <Input type="url" name="url" placeholder="https://" defaultValue={item?.url ?? ""} />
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
