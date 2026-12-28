import { and, eq, ne, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { dayNotes, projectEntries, projects, tasks, type DayNote } from "@/server/db/schema";
import { addEntry, entryNote } from "@/server/projects/service";

/**
 * A learning or result. With a project it is a project entry, without one a `day_notes` row, never both.
 * `projectName` is the project's current name, or the kept name of a deleted one.
 */
export type Note = {
  id: string;
  day: string;
  kind: DayNote["kind"];
  text: string;
  url: string | null;
  projectId: string | null;
  projectName: string | null;
  createdAt: number;
};

function read(db: Db, id?: string): Note[] {
  const only = (column: typeof dayNotes.id | typeof projectEntries.id): SQL | undefined => (id === undefined ? undefined : eq(column, id));
  const free = db
    .select({
      id: dayNotes.id,
      day: dayNotes.day,
      kind: dayNotes.kind,
      text: dayNotes.text,
      url: dayNotes.url,
      projectName: dayNotes.projectName,
      createdAt: dayNotes.createdAt,
    })
    .from(dayNotes)
    .where(only(dayNotes.id))
    .all();
  const onProject = db
    .select({ entry: projectEntries, projectName: projects.name })
    .from(projectEntries)
    .innerJoin(projects, eq(projects.id, projectEntries.projectId))
    .where(and(ne(projectEntries.kind, "problem"), only(projectEntries.id)))
    .all();
  return [
    ...free.map((n) => ({ ...n, projectId: null })),
    ...onProject.map(({ entry, projectName }) => ({ ...entryNote(entry), projectId: entry.projectId, projectName })),
  ];
}

function get(db: Db, id: string): Note {
  const [n] = read(db, id);
  if (!n) throw new Error("Note not found");
  return n;
}

type NewNote = Pick<Note, "day" | "kind" | "text" | "url" | "projectId"> & { taskId: string | null };

/** `kept` is what a note keeps when it moves. */
function insert(db: Db, { projectId, taskId, ...n }: NewNote, kept?: Pick<Note, "id" | "createdAt">): Note {
  // With a project the task is dropped, because project_entries has no column for it.
  const { id } = projectId
    ? addEntry(db, projectId, { ...kept, kind: n.kind === "result" ? "outcome" : "learning", text: n.text, url: n.url, loggedOn: n.day })
    : db.insert(dayNotes).values({ ...kept, ...n, taskId }).returning().get();
  return get(db, id);
}

/** Saved without a task when the given one was deleted in the meantime, so the text is not lost. */
export function createNote(db: Db, input: NewNote): Note {
  const task = input.taskId ? db.select({ id: tasks.id }).from(tasks).where(eq(tasks.id, input.taskId)).get() : undefined;
  return insert(db, { ...input, taskId: task?.id ?? null });
}

/** Another project, or none, moves the note to where it then belongs. */
export function updateNote(db: Db, id: string, patch: { text?: string; url?: string | null; projectId?: string | null }): Note {
  return db.transaction(() => {
    const before = get(db, id);
    const text = patch.text ?? before.text;
    const url = patch.url === undefined ? before.url : patch.url;
    const projectId = patch.projectId === undefined ? before.projectId : patch.projectId;
    if (projectId !== before.projectId) {
      deleteNote(db, id);
      return insert(db, { day: before.day, kind: before.kind, text, url, projectId, taskId: null }, { id, createdAt: before.createdAt });
    }
    const table = projectId ? projectEntries : dayNotes;
    db.update(table).set({ text, url }).where(eq(table.id, id)).run();
    return get(db, id);
  });
}

export function deleteNote(db: Db, id: string): void {
  const table = get(db, id).projectId ? projectEntries : dayNotes;
  db.delete(table).where(eq(table.id, id)).run();
}

/** Newest day first, then newest created. */
export function listNotes(db: Db, range?: { from: string; to: string }): Note[] {
  return read(db)
    .filter((n) => !range || (n.day >= range.from && n.day <= range.to))
    .sort((a, b) => b.day.localeCompare(a.day) || b.createdAt - a.createdAt);
}
