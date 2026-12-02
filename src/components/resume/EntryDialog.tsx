"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type EntryField = { name: string; label: string; type?: "text" | "date"; required?: boolean; value?: string | null };

const str = (v: FormDataEntryValue | null) => (v === null || v === "" ? null : String(v));

/** Small create/edit dialog shared by experience and education entries. */
export function EntryDialog({
  title,
  trigger,
  fields,
  onSave,
}: {
  title: string;
  trigger: string;
  fields: EntryField[];
  onSave: (values: Record<string, string | null>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant={trigger.startsWith("Add") ? "default" : "ghost"}>
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          action={(form) =>
            start(async () => {
              try {
                await onSave(Object.fromEntries(fields.map((f) => [f.name, str(form.get(f.name))])));
                setOpen(false);
                setError(null);
              } catch {
                setError("Fill in the required fields.");
              }
            })
          }
          className="grid grid-cols-2 gap-3"
        >
          {fields.map((f) => (
            <Label key={f.name} className={`grid gap-1 text-xs text-text-muted ${f.type === "date" ? "" : "col-span-2"}`}>
              {f.label}
              {f.required ? " *" : ""}
              <Input name={f.name} type={f.type ?? "text"} required={f.required} defaultValue={f.value ?? ""} maxLength={200} />
            </Label>
          ))}
          {error && (
            <p role="alert" className="col-span-2 text-xs text-danger">
              {error}
            </p>
          )}
          <DialogFooter className="col-span-2">
            <Button type="submit" disabled={pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
