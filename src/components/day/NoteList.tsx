"use client";

import Link from "next/link";
import { useState } from "react";
import { stepError } from "@/components/tasks/stepError";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { Button } from "@/components/ui/button";
import { longDay } from "@/lib/format";
import { textLinkCls } from "@/lib/navTab";
import { useUndoable } from "@/lib/useUndoable";
import { deleteNoteAction } from "@/server/day/actions";
import type { Note } from "@/server/day/notes";
import { NoteForm } from "./NoteForm";
import { NoteLink } from "./NoteLink";

function NoteRow({ note, projects, showDay }: { note: Note; projects: Option[]; showDay?: boolean }) {
  // null until the first edit, false after one, so that focus returns to the Edit button.
  const [editing, setEditing] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const removal = useUndoable(async () => {
    const message = await stepError(deleteNoteAction(note.id));
    setError(message);
    // A refusal brings the note back.
    if (message !== null) throw new Error(message);
  });

  if (removal.state !== "idle")
    return (
      <li className="touch-targets flex items-center gap-2 text-sm text-text-muted">
        <span role="status" className="min-w-0 flex-1 truncate">
          Deleted.
        </span>
        {removal.state === "armed" && (
          <Button size="sm" variant="ghost" autoFocus aria-label={`Undo delete of "${note.text}"`} onClick={removal.undo}>
            Undo
          </Button>
        )}
      </li>
    );

  if (editing)
    return (
      <li>
        <NoteForm day={note.day} note={note} projects={projects} onDone={() => setEditing(false)} />
      </li>
    );

  return (
    <li className="touch-targets space-y-1 rounded-md border border-border p-2">
      <p className="whitespace-pre-wrap break-words text-sm">{note.text}</p>
      {note.url && <NoteLink url={note.url} />}
      {note.projectName && <p className="break-words text-xs text-text-muted">{note.projectName}</p>}
      {showDay && (
        <Link href={`/log/${note.day}`} className={textLinkCls}>
          {longDay(note.day)}
        </Link>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" autoFocus={editing === false} aria-label={`Edit "${note.text}"`} onClick={() => setEditing(true)}>
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          autoFocus={removal.restored}
          aria-label={`Delete "${note.text}"`}
          onClick={() => {
            setError(null);
            removal.arm();
          }}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}

/** `showDay` is for a list that spans more than one day. */
export function NoteList({ notes, projects, showDay }: { notes: Note[]; projects: Option[]; showDay?: boolean }) {
  return (
    <ul className="space-y-2">
      {notes.map((n) => (
        <NoteRow key={n.id} note={n} projects={projects} showDay={showDay} />
      ))}
    </ul>
  );
}
