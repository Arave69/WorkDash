"use client";

import { useMemo, useState, useTransition } from "react";
import { MailIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { emailNotes, parseGeminiTasks } from "@/lib/emailTasks";
import { createEmailTasksAction } from "@/server/tasks/actions";
import { GeminiPromptPanel } from "./GeminiPromptPanel";
import { PRIORITY } from "./TaskRow";

export function EmailImportDialog() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [unticked, setUnticked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { tasks, skipped } = useMemo(() => parseGeminiTasks(text), [text]);
  const selected = tasks.filter((_, i) => !unticked.has(i));

  function onText(v: string) {
    setText(v);
    setUnticked(new Set());
    setError(null);
  }

  function toggle(i: number, on: boolean) {
    setUnticked((s) => {
      const n = new Set(s);
      if (on) n.delete(i);
      else n.add(i);
      return n;
    });
  }

  function add() {
    start(async () => {
      const err = await createEmailTasksAction(
        selected.map((t) => ({ title: t.title, dueDate: t.dueDate, priority: t.priority, notes: emailNotes(t) })),
      );
      if (err === null) {
        onText("");
        setOpen(false);
      } else setError(err);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <MailIcon aria-hidden="true" />
          From email
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tasks from email</DialogTitle>
        </DialogHeader>
        <div className="grid max-h-[70vh] gap-3 overflow-y-auto">
          <GeminiPromptPanel />
          <Label className="grid gap-1 text-xs text-text-muted">
            Paste Gemini&apos;s reply
            <Textarea value={text} onChange={(e) => onText(e.target.value)} rows={5} />
          </Label>
          {tasks.length > 0 && (
            <ul className="grid gap-2">
              {tasks.map((t, i) => (
                <li key={i} className="flex items-start gap-2 rounded-md border border-border bg-surface-2 px-3 py-2">
                  <Checkbox checked={!unticked.has(i)} aria-label={`Add "${t.title}"`} onCheckedChange={(v) => toggle(i, v === true)} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm">{t.title}</p>
                    <p className="text-xs text-text-muted">
                      {PRIORITY[t.priority]}
                      {t.dueDate && ` · due ${t.dueDate}`}
                      {t.dueIgnored && <span className="text-warning"> · due date ignored</span>}
                      {t.from && ` · from ${t.from}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {skipped.length > 0 && (
            <div className="text-xs text-text-muted">
              <p>Not imported</p>
              <ul>
                {skipped.map((s, i) => (
                  <li key={i} className="break-words">
                    {s.line} — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {text.trim() && tasks.length === 0 && skipped.length === 0 && <p className="text-xs text-text-muted">Nothing to import yet.</p>}
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" disabled={selected.length === 0 || pending} onClick={add}>
            {selected.length === 1 ? "Add 1 task" : `Add ${selected.length} tasks`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
