"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createBulletAction } from "@/server/resume/actions";

export type ExperienceOption = { id: string; label: string };

export function AddToResumeDialog({ projectId, text, experiences }: { projectId: string; text: string; experiences: ExperienceOption[] }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Add to resume
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add to resume</DialogTitle>
        </DialogHeader>
        <form
          action={(f) =>
            start(async () => {
              try {
                await createBulletAction({ text: String(f.get("text")), experienceId: String(f.get("experienceId")) || null, projectId });
                setMsg(null);
                setOpen(false);
              } catch {
                setMsg("Bullet text is required (max 500 characters).");
              }
            })
          }
          className="grid gap-3"
        >
          <Label className="grid gap-1 text-xs text-text-muted">
            Experience
            <select name="experienceId" defaultValue="" className="h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm">
              <option value="">No experience</option>
              {experiences.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.label}
                </option>
              ))}
            </select>
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Bullet (saved as a draft)
            <Textarea name="text" defaultValue={text} rows={4} maxLength={500} required />
          </Label>
          {msg && (
            <p role="alert" className="text-xs text-danger">
              {msg}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Add draft bullet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
