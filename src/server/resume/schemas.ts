import { z } from "zod";
import { isRealDate } from "@/lib/dates";
import { idInput } from "@/server/tasks/schemas";

import { httpUrl } from "@/server/growth/schemas";

// Not dateInput: jobs and studies can date from before 2000.
const pastDate = z.string().refine(isRealDate, "Use a real date (YYYY-MM-DD)").nullable();
const text = (max: number) => z.string().trim().max(max).nullable().optional();

export const profileInput = z.object({
  fullName: text(120),
  headline: text(200),
  summary: text(2000),
  location: text(120),
  links: z.array(z.object({ label: z.string().trim().min(1).max(60), url: httpUrl })).max(10).nullable().optional(),
});

export const experienceInput = z.object({
  company: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  location: text(120),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: pastDate.optional(),
});

export const educationInput = z.object({
  institution: z.string().trim().min(1).max(200),
  qualification: z.string().trim().min(1).max(200),
  field: text(200),
  startDate: pastDate.optional(),
  endDate: pastDate.optional(),
});

export const bulletInput = z.object({
  text: z.string().trim().min(1).max(500),
  experienceId: idInput.nullable().optional(),
  projectId: idInput.nullable().optional(),
});

export const bulletPatchInput = z
  .object({
    text: z.string().trim().min(1).max(500),
    status: z.enum(["draft", "final"]),
    experienceId: idInput.nullable(),
  })
  .partial();
