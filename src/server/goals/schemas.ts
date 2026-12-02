import { z } from "zod";
import { dateInput } from "@/server/tasks/schemas";

export const goalInput = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  horizon: z.enum(["short", "long"]),
  targetDate: dateInput.optional(),
});

export const goalPatchInput = goalInput
  .extend({
    status: z.enum(["active", "done", "dropped"]),
    progressManual: z.number().int().min(0).max(100).nullable(),
  })
  .partial();
