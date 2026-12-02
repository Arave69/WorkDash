import { z } from "zod";
import { dateInput, idInput } from "@/server/tasks/schemas";

export const PLAN_KINDS = ["skill", "certification", "project", "achievement"] as const;

export const KIND_LABEL: Record<(typeof PLAN_KINDS)[number], string> = {
  skill: "Skill",
  certification: "Certification",
  project: "Project",
  achievement: "Achievement",
};

// Only http(s) links, so a stored url can never run script when clicked.
export const httpUrl =z.string().trim().url().refine((u) => /^https?:\/\//i.test(u), "Use an http(s) link");

export const planItemInput = z.object({
  kind: z.enum(PLAN_KINDS),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).nullable().optional(),
  targetDate: dateInput.optional(),
  url: httpUrl.nullable().optional(),
  goalId: idInput.nullable().optional(),
});

export const planItemPatchInput = planItemInput
  .omit({ kind: true })
  .extend({ status: z.enum(["planned", "in_progress", "done"]) })
  .partial();
