import { z } from "zod";
import { CLOUDS, DIFFICULTIES, RUNTIMES, SCENARIO_TYPES } from "@/server/db/schema";

export type ScenarioType = (typeof SCENARIO_TYPES)[number];
export type Runtime = (typeof RUNTIMES)[number];

export const RUNTIME_FOR: Record<Exclude<ScenarioType, "custom">, Runtime> = {
  sql_optimize: "sql",
  etl_debug: "python",
  architecture: "text",
  cost_spike: "text",
};

export const labRequestSchema = z
  .object({
    scenarioType: z.enum(SCENARIO_TYPES),
    cloud: z.enum(CLOUDS),
    difficulty: z.enum(DIFFICULTIES),
    runtime: z.enum(RUNTIMES).optional(),
    topic: z.string().trim().min(1).max(300).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.scenarioType !== "custom") return;
    if (!v.runtime) ctx.addIssue({ code: "custom", path: ["runtime"], message: "runtime is required for custom labs" });
    if (!v.topic) ctx.addIssue({ code: "custom", path: ["topic"], message: "topic is required for custom labs" });
  });
export type LabRequest = z.infer<typeof labRequestSchema>;

export const labBlockSchema = z.object({
  title: z.string().trim().min(1).max(200),
  brief_md: z.string().max(12000).includes("## Your task"),
  setup_code: z.string().max(50000).optional(),
  hints_md: z.string().max(4000).optional(),
  rubric_md: z.string().min(1).max(4000),
});

export const runtimeOf = (r: LabRequest): Runtime =>
  r.scenarioType === "custom" ? (r.runtime as Runtime) : RUNTIME_FOR[r.scenarioType];
