import { z } from "zod";
import { httpUrl } from "@/server/growth/schemas";
import { idInput, logInput } from "@/server/tasks/schemas";

/** A real day, today or earlier. */
export const pastDay = logInput.shape.day;

const textLength = "Enter a text of 1 to 2000 characters";

export const noteInput = z.object({
  day: pastDay,
  kind: z.enum(["learning", "result"]),
  text: z.string().trim().min(1, textLength).max(2000, textLength),
  url: z
    .string()
    .trim()
    .transform((s) => s || null)
    .pipe(httpUrl.max(2000, "The link is longer than 2000 characters").nullable())
    .nullable(),
  projectId: idInput.nullable(),
  taskId: idInput.nullable(),
});

export const notePatchInput = noteInput.omit({ day: true, kind: true, taskId: true }).partial();
