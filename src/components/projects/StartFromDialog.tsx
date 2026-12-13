"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startFromAction } from "@/server/projects/actions";

export function StartFromDialog({ projectId, defaultName }: { projectId: string; defaultName: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Start a project like this
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start a project like this</DialogTitle>
        </DialogHeader>
        <form
          action={(form) =>
            start(async () => {
              try {
                const { id } = await startFromAction(projectId, String(form.get("name")));
                router.push(`/projects/${id}`);
              } catch {
                setError("Enter a name.");
              }
            })
          }
          className="grid gap-3"
        >
          <Label className="grid gap-1 text-xs text-text-muted">
            New project name
            <Input name="name" defaultValue={`${defaultName} (copy)`.slice(0, 200)} required maxLength={200} />
          </Label>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
