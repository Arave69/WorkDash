"use client";

import { useRef, useState, useTransition } from "react";
import { stepError } from "@/components/tasks/stepError";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { changedFields } from "@/lib/changed";
import { createNoteAction, updateNoteAction } from "@/server/day/actions";
import type { Note } from "@/server/day/notes";

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";
const fieldCls = "grid gap-1 text-xs text-text-muted";

type Props = {
  day: string;
  /** Left out, the form asks. */
  kind?: Note["kind"];
  projects: Option[];
  /** The project a new note starts on. */
  projectId?: string | null;
  taskId?: string | null;
  /** Given, the form edits it. */
  note?: Note;
  /** Called after each save, and by Cancel while editing. */
  onDone?: () => void;
  /** Keeps the dialog around the form open while a save runs. */
  hold?: (save: Promise<string | null>) => Promise<string | null>;
};

/** Adds a learning or result, or edits `note`. */
export function NoteForm({ day, kind, projects, projectId, taskId = null, note, onDone, hold }: Props) {
  // The note as it was when the form opened: only what the owner changed from this is sent.
  const [before] = useState(note);
  const [picked, setPicked] = useState<Note["kind"]>("learning");
  const initialProject = (before ? before.projectId : projectId) ?? "";
  const [project, setProject] = useState(initialProject);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [pending, start] = useTransition();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const shownKind = before?.kind ?? kind ?? picked;
  const chosen = projects.find((p) => p.id === project);

  // onSubmit, not action: a form action resets the fields, losing typed values on a failed save.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const values = { text: String(data.get("text")), url: String(data.get("url")).trim() || null, projectId: chosen?.id ?? null };
    setAdded(false);
    start(async () => {
      // An unchanged project must not be sent: it would undo a move made elsewhere.
      const save = stepError(
        before
          ? updateNoteAction(before.id, changedFields<typeof values>({ text: before.text, url: before.url, projectId: before.projectId }, values))
          : createNoteAction({ day, kind: shownKind, ...values, taskId }),
      );
      const message = await (hold ? hold(save) : save);
      setError(message);
      if (message !== null) return;
      if (!before) {
        form.reset();
        setPicked("learning");
        setProject(initialProject);
        setAdded(true);
        textRef.current?.focus();
      }
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} onChange={() => setAdded(false)} className="touch-targets grid gap-3">
      {!before && !kind && (
        <Label className={fieldCls}>
          Type
          <select value={picked} onChange={(e) => setPicked(e.target.value as Note["kind"])} className={selectCls}>
            <option value="learning">Learning</option>
            <option value="result">Result</option>
          </select>
        </Label>
      )}
      <Label className={fieldCls}>
        {shownKind === "result" ? "Result" : "Learning"}
        <Textarea ref={textRef} name="text" defaultValue={before?.text} rows={3} required maxLength={2000} readOnly={pending} autoFocus={!!before} />
      </Label>
      {shownKind === "result" && <p className="text-xs text-text-muted">Include a number, such as “Cut report time from 20 to 3 minutes”.</p>}
      <Label className={fieldCls}>
        Link (optional)
        <Input type="url" name="url" defaultValue={before?.url ?? ""} maxLength={2000} placeholder="https://" readOnly={pending} />
      </Label>
      <Label className={fieldCls}>
        Project
        <select value={chosen?.id ?? ""} onChange={(e) => setProject(e.target.value)} className={selectCls}>
          <option value="">None</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </Label>
      {chosen && !chosen.hidden && <p className="text-xs text-text-muted">Notes on this project can reach Claude.</p>}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p role="status" className="mr-auto text-xs text-text-muted empty:absolute">
          {added ? "Added." : ""}
        </p>
        {before && (
          <Button type="button" variant="ghost" disabled={pending} onClick={onDone}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {before ? "Save" : "Add"}
        </Button>
      </div>
    </form>
  );
}
