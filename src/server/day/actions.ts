"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, type Db } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { markPlanned, markWrapped } from "./marks";
import * as notes from "./notes";
import { noteInput, notePatchInput, pastDay } from "./schemas";

function refresh() {
  revalidatePath("/");
  revalidatePath("/log");
  revalidatePath("/log/[day]", "page");
  revalidatePath("/projects");
  revalidatePath("/projects/[id]", "page");
}

/** Returns an error message, or null on success. */
function save(change: (db: Db) => unknown): string | null {
  try {
    change(getDb());
  } catch (e) {
    if (e instanceof z.ZodError) return e.issues[0].message;
    return e instanceof Error ? e.message : String(e);
  }
  refresh();
  return null;
}

export async function createNoteAction(input: z.input<typeof noteInput>): Promise<string | null> {
  await requireSession();
  return save((db) => notes.createNote(db, noteInput.parse(input)));
}

export async function updateNoteAction(id: string, patch: z.input<typeof notePatchInput>): Promise<string | null> {
  await requireSession();
  return save((db) => notes.updateNote(db, idInput.parse(id), notePatchInput.parse(patch)));
}

export async function deleteNoteAction(id: string): Promise<string | null> {
  await requireSession();
  return save((db) => notes.deleteNote(db, idInput.parse(id)));
}

/** `day` is the one shown on the page, which can be yesterday just after midnight. */
export async function startDayAction(day: string): Promise<string | null> {
  await requireSession();
  return save((db) => markPlanned(db, pastDay.parse(day), Date.now()));
}

/** `day` is the one shown on the page. */
export async function finishDayAction(day: string): Promise<string | null> {
  await requireSession();
  return save((db) => markWrapped(db, pastDay.parse(day), Date.now()));
}
