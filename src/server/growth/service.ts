import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { planItems, type PlanItem } from "@/server/db/schema";

export type NewPlanItemInput = {
  kind: PlanItem["kind"];
  title: string;
  description?: string | null;
  targetDate?: string | null;
  url?: string | null;
  goalId?: string | null;
};

export type PlanItemPatch = Partial<Pick<PlanItem, "title" | "description" | "targetDate" | "url" | "goalId" | "status">>;

export function createPlanItem(db: Db, input: NewPlanItemInput): PlanItem {
  return db.insert(planItems).values(input).returning().get();
}

export function updatePlanItem(db: Db, id: string, patch: PlanItemPatch, nowMs: number): PlanItem {
  const extra: Partial<PlanItem> = {};
  if (patch.status === "done") {
    const current = db.select().from(planItems).where(eq(planItems.id, id)).get();
    if (current?.status !== "done") extra.completedAt = nowMs;
  } else if (patch.status) {
    extra.completedAt = null;
  }
  const p = db.update(planItems).set({ ...patch, ...extra }).where(eq(planItems.id, id)).returning().get();
  if (!p) throw new Error(`Plan item ${id} not found`);
  return p;
}

export function deletePlanItem(db: Db, id: string): void {
  db.delete(planItems).where(eq(planItems.id, id)).run();
}

export function listPlanItems(db: Db, kind?: PlanItem["kind"]): PlanItem[] {
  return db
    .select()
    .from(planItems)
    .where(kind ? eq(planItems.kind, kind) : undefined)
    .orderBy(sql`case ${planItems.status} when 'in_progress' then 0 when 'planned' then 1 else 2 end`, asc(planItems.createdAt))
    .all();
}
