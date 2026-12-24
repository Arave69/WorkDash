import { z } from "zod";
import { isRealDate } from "@/lib/dates";

export const idInput = z.string().min(1);
export const dateInput = z.string().refine(isRealDate, "Use a real date (YYYY-MM-DD)").nullable();

export const taskPatchInput = z
  .object({
    title: z.string().trim().min(1).max(300),
    notes: z.string().max(5000).nullable(),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    scheduledFor: dateInput,
    endDate: dateInput,
    includeWeekends: z.boolean(),
    dueDate: dateInput,
    estimateMin: z.number().int().min(1).max(6000).nullable(),
    actualMin: z.number().int().min(0).max(100_000),
    goalId: idInput.nullable(),
    planItemId: idInput.nullable(),
    projectId: idInput.nullable(),
  })
  .partial();

export const emailTasksInput = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(300),
      dueDate: dateInput,
      priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      notes: z.string().max(1000).nullable(),
    }),
  )
  .min(1)
  .max(20);
