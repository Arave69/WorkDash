"use client";

import { useState, useTransition } from "react";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { NoteLink } from "@/components/day/NoteLink";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useUndoable } from "@/lib/useUndoable";
import { addEntryAction, deleteEntryAction, moveEntryAction, updateEntryAction } from "@/server/projects/actions";
import type { EntryKind, ProjectEntry } from "@/server/db/schema";
import { AddToResumeDialog, type ExperienceOption } from "./AddToResumeDialog";

const LABELS = { problem: "Problem", learning: "Learning", outcome: "Outcome" } as const;

/** Text field plus, for problems, the fix field. Used for both add and edit. */
function EntryForm({
  kind,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  kind: EntryKind;
  initial?: ProjectEntry;
  submitLabel: string;
  onSubmit: (v: { text: string; solution: string | null }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const problem = kind === "problem";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const solution = String(f.get("solution") ?? "").trim();
        start(async () => {
          try {
            await onSubmit({ text: String(f.get("text")), solution: problem ? solution || null : null });
            setError(null);
            form.reset();
          } catch {
            setError("Text is required.");
          }
        });
      }}
      className="grid gap-2"
    >
      {problem ? (
        <>
          <Input name="text" aria-label="Problem" placeholder="Problem" defaultValue={initial?.text} required maxLength={2000} />
          <Textarea name="solution" aria-label="How I solved it" placeholder="How I solved it" defaultValue={initial?.solution ?? ""} rows={2} maxLength={4000} />
        </>
      ) : (
        <Textarea name="text" aria-label={LABELS[kind]} placeholder={LABELS[kind]} defaultValue={initial?.text} rows={2} required maxLength={2000} />
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function EntryRow({
  entry,
  first,
  last,
  experiences,
}: {
  entry: ProjectEntry;
  first: boolean;
  last: boolean;
  experiences: ExperienceOption[];
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [moveError, setMoveError] = useState<string | null>(null);
  const removal = useUndoable(() => deleteEntryAction(entry.id));

  function move(dir: "up" | "down") {
    start(async () => {
      try {
        await moveEntryAction(entry.id, dir);
        setMoveError(null);
      } catch {
        setMoveError("Could not move. Try again.");
      }
    });
  }

  if (removal.state !== "idle")
    return (
      <li className="flex items-center gap-2 text-sm text-text-muted">
        <span role="status" className="min-w-0 flex-1 truncate">
          Deleted.
        </span>
        {removal.state === "armed" && (
          <Button size="sm" variant="ghost" autoFocus aria-label={`Undo delete of "${entry.text}"`} onClick={removal.undo}>
            Undo
          </Button>
        )}
      </li>
    );

  if (editing)
    return (
      <li>
        <EntryForm
          kind={entry.kind}
          initial={entry}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (v) => {
            await updateEntryAction(entry.id, entry.kind === "problem" ? v : { text: v.text });
            setEditing(false);
          }}
        />
      </li>
    );

  return (
    <li className={`space-y-1 rounded-md border border-border p-2 ${pending ? "opacity-60" : ""}`}>
      <p className="whitespace-pre-wrap break-words text-sm">{entry.text}</p>
      {entry.url && <NoteLink url={entry.url} />}
      {entry.kind === "problem" && entry.solution && (
        <p className="whitespace-pre-wrap break-words text-sm text-text-muted">
          <span className="font-medium">Fix:</span> {entry.solution}
        </p>
      )}
      {moveError && (
        <p role="alert" className="text-xs text-danger">
          {moveError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={first || pending} onClick={() => move("up")}>
          <ArrowUpIcon aria-hidden="true" />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={last || pending} onClick={() => move("down")}>
          <ArrowDownIcon aria-hidden="true" />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={removal.arm}>
          Delete
        </Button>
        {entry.kind === "outcome" && <AddToResumeDialog projectId={entry.projectId} text={entry.text} experiences={experiences} />}
      </div>
    </li>
  );
}

export function EntryList({
  projectId,
  kind,
  entries,
  experiences = [],
}: {
  projectId: string;
  kind: EntryKind;
  entries: ProjectEntry[];
  experiences?: ExperienceOption[];
}) {
  const mine = entries.filter((e) => e.kind === kind);
  return (
    <div className="space-y-3">
      {mine.length > 0 && (
        <ul className="space-y-2">
          {mine.map((e, i) => (
            <EntryRow key={e.id} entry={e} first={i === 0} last={i === mine.length - 1} experiences={experiences} />
          ))}
        </ul>
      )}
      <EntryForm kind={kind} submitLabel={`Add ${LABELS[kind].toLowerCase()}`} onSubmit={(v) => addEntryAction(projectId, { kind, ...v })} />
    </div>
  );
}
