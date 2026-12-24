import { asc } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { taskSteps, type Task, type TaskStep } from "@/server/db/schema";
import { loggedByTask } from "./log";

export type TaskView = Task & { totalMin: number; todayMin: number; steps: TaskStep[] };

/** Adds each task's logged time and steps. */
export function withDetails(db: Db, list: Task[], today: string): TaskView[] {
  const total = loggedByTask(db);
  const todays = loggedByTask(db, { from: today, to: today });
  // shortcut: reads every step, filter by task in SQL if the table ever gets slow to load.
  const steps = Map.groupBy(db.select().from(taskSteps).orderBy(asc(taskSteps.sortOrder), asc(taskSteps.id)).all(), (s) => s.taskId);
  return list.map((t) => ({
    ...t,
    totalMin: t.actualMin + (total.get(t.id) ?? 0),
    todayMin: todays.get(t.id) ?? 0,
    steps: steps.get(t.id) ?? [],
  }));
}
