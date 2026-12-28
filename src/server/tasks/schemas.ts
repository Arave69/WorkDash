import { z } from "zod";
import { isPlanDate, todayKL } from "@/lib/dates";

export const idInput = z.string().min(1);
export const dateInput = z.string().refine(isPlanDate, "Use a real date from 2000 to 2199 (YYYY-MM-DD)").nullable();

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

const minutes = "Enter whole minutes from 1 to 1440";

export const logInput = z.object({
  day: dateInput.unwrap().refine((d) => d <= todayKL(), "Pick today or an earlier day"),
  minutes: z.number(minutes).int(minutes).min(1, minutes).max(1440, minutes),
});

export const logPatchInput = logInput.partial().refine((p) => p.day !== undefined || p.minutes !== undefined, "Nothing to change");

const stepLength = "Enter a step of 1 to 200 characters";
export const stepText = z.string().trim().min(1, stepLength).max(200, stepLength);

export const stopInput = z.object({ startedAt: z.number().int(), at: z.number().int().nullable() }).optional();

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
