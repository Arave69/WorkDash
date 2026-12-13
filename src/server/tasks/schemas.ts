import { z } from "zod";

export const idInput = z.string().min(1);
export const dateInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const taskPatchInput = z
  .object({
    title: z.string().trim().min(1).max(300),
    notes: z.string().max(5000).nullable(),
    priority: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    scheduledFor: dateInput,
    dueDate: dateInput,
    estimateMin: z.number().int().min(1).max(1440).nullable(),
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
