"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { deleteProjectAction } from "@/server/projects/actions";

export function DeleteProjectButton({ projectId, name, hidden, hasTasks }: { projectId: string; name: string; hidden: boolean; hasTasks: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  // Follows `hidden` until the owner clicks: the project can be hidden while this page is open.
  // Always offered: it also decides whether logged hours keep the project's name.
  const [choice, setChoice] = useState<boolean | null>(null);
  const keep = choice ?? !hidden;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setChoice(null);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent className="touch-targets">
        <DialogHeader>
          <DialogTitle>Delete project?</DialogTitle>
          <DialogDescription>
            &ldquo;{name}&rdquo; will be deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {hidden && hasTasks && <p className="text-sm">Its tasks stay, and Claude can then see them. If they are private, delete them first.</p>}
        <Label className="flex items-center gap-2 font-normal pointer-coarse:min-h-11">
          <Checkbox checked={keep} onCheckedChange={(v) => setChoice(v === true)} />
          Keep its learnings and results in the Log
        </Label>
        <p className="text-xs text-text-muted">Without it, logged hours also lose the project&rsquo;s name. Problems, links, tags and screenshots are removed either way.</p>
        <DialogFooter>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  await deleteProjectAction(projectId, keep);
                  router.push("/projects");
                } catch {
                  setError("Could not delete the project. Try again.");
                }
              })
            }
          >
            Delete project
          </Button>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
