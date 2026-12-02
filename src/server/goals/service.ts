import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { goals, tasks, type Goal, type Task } from "@/server/db/schema";

export type GoalWithProgress = Goal & { progress: number; taskCount: number; doneCount: number };

export type NewGoalInput = {
  title: string;
  description?: string | null;
  horizon: Goal["horizon"];
  targetDate?: string | null;
};

export type GoalPatch = Partial<Pick<Goal, "title" | "description" | "horizon" | "targetDate" | "status" | "progressManual">>;

export function goalProgress(manual: number | null, linked: { status: Task["status"] }[]): number {
  if (manual != null) return manual;
  if (!linked.length) return 0;
  return Math.round((linked.filter((t) => t.status === "done").length / linked.length) * 100);
}

export function createGoal(db: Db, input: NewGoalInput): Goal {
  return db.insert(goals).values(input).returning().get();
}

export function updateGoal(db: Db, id: string, patch: GoalPatch): Goal {
  const g = db.update(goals).set(patch).where(eq(goals.id, id)).returning().get();
  if (!g) throw new Error(`Goal ${id} not found`);
  return g;
}

/** Linked tasks and plan items are kept and unlinked (FK ON DELETE SET NULL). */
export function deleteGoal(db: Db, id: string): void {
  db.delete(goals).where(eq(goals.id, id)).run();
}

export function linkTaskToGoal(db: Db, taskId: string, goalId: string | null): void {
  db.update(tasks).set({ goalId }).where(eq(tasks.id, taskId)).run();
}

export function listGoals(db: Db, filter: { status?: Goal["status"]; horizon?: Goal["horizon"] } = {}): GoalWithProgress[] {
  const where: SQL[] = [];
  if (filter.status) where.push(eq(goals.status, filter.status));
  if (filter.horizon) where.push(eq(goals.horizon, filter.horizon));
  const rows = db
    .select({
      goal: goals,
      taskCount: sql<number>`count(${tasks.id})`,
      doneCount: sql<number>`coalesce(sum(case when ${tasks.status} = 'done' then 1 else 0 end), 0)`,
    })
    .from(goals)
    .leftJoin(tasks, eq(tasks.goalId, goals.id))
    .where(and(...where))
    .groupBy(goals.id)
    // Nearest target date first; goals without a date last.
    .orderBy(sql`${goals.targetDate} is null`, asc(goals.targetDate), asc(goals.createdAt))
    .all();
  return rows.map(({ goal, taskCount, doneCount }) => {
    const total = Number(taskCount);
    const done = Number(doneCount);
    const auto = total ? Math.round((done / total) * 100) : 0;
    return { ...goal, taskCount: total, doneCount: done, progress: goal.progressManual ?? auto };
  });
}
