"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSnippetAction } from "@/server/projects/actions";

export function NewSnippetDialog({ projectId }: { projectId?: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setError(null);
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <PlusIcon aria-hidden="true" />
          New snippet
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New snippet</DialogTitle>
        </DialogHeader>
        {/* onSubmit, not action: a form action resets the fields, losing typed values on a failed save. */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            const form = new FormData(e.currentTarget);
            start(async () => {
              try {
                const { id } = await createSnippetAction(
                  {
                    title: String(form.get("title")),
                    language: String(form.get("language")),
                    code: String(form.get("code")),
                    adaptNotes: String(form.get("adaptNotes")),
                  },
                  projectId,
                );
                setError(null);
                if (projectId) {
                  setOpen(false);
                  router.refresh();
                } else router.push(`/projects/code/${id}`);
              } catch {
                setError("Could not save. Enter a title and some code.");
              }
            });
          }}
          className="grid gap-3"
        >
          <Label className="grid gap-1 text-xs text-text-muted">
            Title
            <Input name="title" required maxLength={200} />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Language
            <Input name="language" maxLength={30} placeholder="sql, python, ts" />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            Code
            <Textarea name="code" required rows={10} maxLength={200000} spellCheck={false} className="font-mono text-xs" />
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted">
            How to adapt
            <Textarea name="adaptNotes" rows={3} maxLength={5000} />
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
