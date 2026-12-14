import { z } from "zod";
import { dateInput, idInput } from "@/server/tasks/schemas";
import { httpUrl, PLAN_KINDS } from "@/server/growth/schemas";
import { experienceInput } from "@/server/resume/schemas";
import { HORIZONS } from "@/server/db/schema";
import { entryInput } from "@/server/projects/schemas";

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
    payload: z.object({ title, priority: priority.optional(), scheduledFor: date, estimateMin: estimateMin.optional(), goalId: ref, planItemId: ref, projectId: ref }),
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
    payload: z.object({ title, description: z.string().max(5000).nullable().optional(), horizon: z.enum(HORIZONS), targetDate: date }),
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
    payload: z.object({ text: bulletText, experienceId: ref, planItemId: ref, projectId: ref, labId: ref }),
  }),
  z.object({
    type: z.literal("experience.create"),
    // Same rules as the Resume page's own form, so imported roles edit, sort and print normally.
    payload: experienceInput.extend({ bullets: z.array(bulletText).max(15).optional() }),
  }),
  z.object({
    type: z.literal("project_entry.create"),
    // Same limits as the project page's own entry form.
    payload: entryInput.extend({ projectId: idInput }),
  }),
  z.object({
    type: z.literal("radar_item.save"),
    payload: z.object({
      title,
      url: httpUrl,
      summary: z.string().trim().max(1000).optional(),
      category: z.enum(["claude_model", "claude_code", "mcp", "cloud_data_tool", "other"]).default("other"),
    }),
  }),
]);

export type Suggestion = z.infer<typeof suggestionSchema>;
export type SuggestionType = Suggestion["type"];

/** Research replies never see record ids, so they may only create. */
export const RESEARCH_TYPES: readonly SuggestionType[] = ["task.create", "goal.create", "plan_item.create", "radar_item.save"];

/** Find the first fenced block tagged `tag`; the rest of the text is prose. The JSON is unvalidated. */
export function extractJsonBlock(text: string, tag: string): { prose: string; json: unknown; found: boolean; error?: string } {
  const open = new RegExp("```" + tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[ \\t]*\\r?\\n");
  const m = open.exec(text);
  if (!m) return { prose: text.trim(), json: undefined, found: false };

  // Fences may appear inside JSON strings, so try each later ``` as the closer until the body parses.
  const start = m.index + m[0].length;
  const join = (end: number) => (text.slice(0, m.index) + "\n" + text.slice(end)).replace(/\n{3,}/g, "\n\n").trim();
  let error = "No closing fence";
  let end = text.indexOf("```", start);
  let last = end;
  while (end !== -1) {
    try {
      return { prose: join(end + 3), json: JSON.parse(text.slice(start, end)), found: true };
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    last = end;
    end = text.indexOf("```", end + 3);
  }
  return { prose: join(last === -1 ? text.length : last + 3), json: undefined, found: true, error };
}

/** Split a Claude reply into prose and validated suggestions. Only the first block counts. */
export function extractSuggestions(text: string, mode: ClaudeMode): { prose: string; items: Suggestion[]; invalid: number } {
  const { prose, json: raw, found, error } = extractJsonBlock(text, "suggestions");
  if (!found) return { prose, items: [], invalid: 0 };
  if (error !== undefined || !Array.isArray(raw)) return { prose, items: [], invalid: 1 };

  const items: Suggestion[] = [];
  for (const entry of raw) {
    const r = suggestionSchema.safeParse(entry);
    if (r.success && (mode === "advice" || RESEARCH_TYPES.includes(r.data.type))) items.push(r.data);
  }
  return { prose, items, invalid: raw.length - items.length };
}
