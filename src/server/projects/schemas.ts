import { z } from "zod";
import type { ProjectStatus } from "@/server/db/schema";
import { httpUrl } from "@/server/growth/schemas";
import { dateInput, idInput } from "@/server/tasks/schemas";

export const PROJECT_STATUSES = ["planned", "in_progress", "done"] as const;

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: "Planned",
  in_progress: "Current",
  done: "Done",
};

export const projectInput = z.object({
  name: z.string().trim().min(1).max(200),
  summary: z.string().max(5000).nullable().optional(),
  context: z.string().max(200).nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  startDate: dateInput.optional(),
  endDate: dateInput.optional(),
  targetDate: dateInput.optional(),
  goalId: idInput.nullable().optional(),
  hiddenFromClaude: z.boolean().optional(),
});

export const projectPatchInput = projectInput.partial();

export const entryInput = z.object({
  kind: z.enum(["learning", "problem", "outcome"]),
  text: z.string().trim().min(1).max(2000),
  solution: z
    .string()
    .trim()
    .max(4000)
    .transform((s) => s || null)
    .nullable()
    .optional(),
});

export const linkInput = z.object({
  label: z.string().trim().min(1).max(80),
  url: httpUrl,
});

export const tagNamesInput = z.array(z.string().max(40)).max(30);
