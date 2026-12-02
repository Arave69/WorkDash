import { z } from "zod";
import { dateInput, idInput } from "@/server/tasks/schemas";
import { httpUrl, PLAN_KINDS } from "@/server/growth/schemas";

export type ClaudeMode = "advice" | "research";

const title = z.string().trim().min(1).max(200);
const priority = z.number().int().min(1).max(3);
const estimateMin = z.number().int().min(1).max(1440);
const date = dateInput.optional();
const ref = idInput.nullable().optional();
const bulletText = z.string().trim().min(1).max(500);
const atLeastOne = (keys: string[]) => (p: Record<string, unknown>) => keys.some((k) => p[k] !== undefined);

export const suggestionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("task.create"),
    payload: z.object({ title, priority: priority.optional(), scheduledFor: date, estimateMin: estimateMin.optional(), goalId: ref, planItemId: ref }),
  }),
  z.object({
    type: z.literal("task.update"),
    payload: z
      .object({
        id: idInput,
        priority: priority.optional(),
        status: z.enum(["todo", "in_progress", "done"]).optional(),
        scheduledFor: date,
        estimateMin: estimateMin.optional(),
      })
      .refine(atLeastOne(["priority", "status", "scheduledFor", "estimateMin"]), "Nothing to change"),
  }),
  z.object({
    type: z.literal("goal.create"),
    payload: z.object({ title, description: z.string().max(5000).nullable().optional(), horizon: z.enum(["short", "long"]), targetDate: date }),
  }),
  z.object({
    type: z.literal("goal.breakdown"),
    payload: z.object({
      goalId: idInput,
      tasks: z.array(z.object({ title, estimateMin: estimateMin.optional(), priority: priority.optional() })).min(1).max(10),
    }),
  }),
  z.object({
    type: z.literal("plan_item.create"),
    payload: z.object({
      kind: z.enum(PLAN_KINDS),
      title,
      description: z.string().max(5000).nullable().optional(),
      targetDate: date,
      url: httpUrl.nullable().optional(),
    }),
  }),
  z.object({
    type: z.literal("plan_item.update"),
    payload: z
      .object({ id: idInput, status: z.enum(["planned", "in_progress", "done"]).optional(), targetDate: date })
      .refine(atLeastOne(["status", "targetDate"]), "Nothing to change"),
  }),
  z.object({
    type: z.literal("resume_bullet.create"),
    payload: z.object({ text: bulletText, experienceId: ref, planItemId: ref }),
  }),
  z.object({
    type: z.literal("experience.create"),
    payload: z.object({
      company: title,
      role: title,
      startDate: z.string().trim().min(1).max(20),
      endDate: z.string().trim().max(20).nullable().optional(),
      location: z.string().trim().max(200).nullable().optional(),
      bullets: z.array(bulletText).max(15).optional(),
    }),
  }),
]);

export type Suggestion = z.infer<typeof suggestionSchema>;
export type SuggestionType = Suggestion["type"];

/** Research replies never see record ids, so they may only create. */
export const RESEARCH_TYPES: readonly SuggestionType[] = ["task.create", "goal.create", "plan_item.create"];

const FENCE = /```suggestions[ \t]*\r?\n([\s\S]*?)```/;

/** Split a Claude reply into prose and validated suggestions. Only the first block counts. */
export function extractSuggestions(text: string, mode: ClaudeMode): { prose: string; items: Suggestion[]; invalid: number } {
  const m = FENCE.exec(text);
  if (!m) return { prose: text.trim(), items: [], invalid: 0 };

  const prose = (text.slice(0, m.index) + "\n" + text.slice(m.index + m[0].length)).replace(/\n{3,}/g, "\n\n").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(m[1]);
  } catch {
    return { prose, items: [], invalid: 1 };
  }
  if (!Array.isArray(raw)) return { prose, items: [], invalid: 1 };

  const items: Suggestion[] = [];
  for (const entry of raw) {
    const r = suggestionSchema.safeParse(entry);
    if (r.success && (mode === "advice" || RESEARCH_TYPES.includes(r.data.type))) items.push(r.data);
  }
  return { prose, items, invalid: raw.length - items.length };
}
