import { asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { taskSteps, tasks, type TaskStep } from "@/server/db/schema";

const MAX_STEPS = 100;

function get(db: Db, id: string): TaskStep {
  const s = db.select().from(taskSteps).where(eq(taskSteps.id, id)).get();
  if (!s) throw new Error(`Step ${id} not found`);
  return s;
}

function save(db: Db, id: string, values: Partial<TaskStep>): TaskStep {
  return db.update(taskSteps).set(values).where(eq(taskSteps.id, id)).returning().get();
}

/** Added last. */
export function addStep(db: Db, taskId: string, text: string, doneAt: number | null = null): TaskStep {
  return db.transaction(() => {
    if (!db.select().from(tasks).where(eq(tasks.id, taskId)).get()) throw new Error(`Task ${taskId} not found`);
    const { n, last } = db
      .select({ n: sql<number>`count(*)`, last: sql<number>`coalesce(max(${taskSteps.sortOrder}), 0)` })
      .from(taskSteps)
      .where(eq(taskSteps.taskId, taskId))
      .get()!;
    if (n >= MAX_STEPS) throw new Error(`A task can have at most ${MAX_STEPS} steps`);
    return db.insert(taskSteps).values({ taskId, text, doneAt, sortOrder: last + 1 }).returning().get();
  });
}

export function renameStep(db: Db, id: string, text: string): TaskStep {
  get(db, id);
  return save(db, id, { text });
}

export function setStepDone(db: Db, id: string, done: boolean, nowMs: number): TaskStep {
  const s = get(db, id);
  return save(db, id, { doneAt: done ? (s.doneAt ?? nowMs) : null });
}

export function moveStep(db: Db, id: string, dir: "up" | "down"): void {
  db.transaction(() => {
    const s = get(db, id);
    const all = db
      .select()
      .from(taskSteps)
      .where(eq(taskSteps.taskId, s.taskId))
      .orderBy(asc(taskSteps.sortOrder), asc(taskSteps.id))
      .all();
    const other = all[all.findIndex((x) => x.id === id) + (dir === "up" ? -1 : 1)];
    if (!other) return;
    save(db, id, { sortOrder: other.sortOrder });
    save(db, other.id, { sortOrder: s.sortOrder });
  });
}

export function deleteStep(db: Db, id: string): void {
  get(db, id);
  db.delete(taskSteps).where(eq(taskSteps.id, id)).run();
}
