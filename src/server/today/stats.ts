import type { Lab, PlanItem } from "@/server/db/schema";

export function labCounts(labs: Pick<Lab, "status">[]): { active: number; submitted: number; reviewed: number } {
  const out = { active: 0, submitted: 0, reviewed: 0 };
  for (const l of labs) out[l.status]++;
  return out;
}

export function growthCounts(items: Pick<PlanItem, "kind" | "status">[]): { inProgress: number; certsDone: number } {
  return {
    inProgress: items.filter((i) => i.status === "in_progress").length,
    certsDone: items.filter((i) => i.kind === "certification" && i.status === "done").length,
  };
}
