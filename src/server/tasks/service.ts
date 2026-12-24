import { and, asc, between, eq, gte, isNotNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { tasks, workLog, type Task } from "@/server/db/schema";
import { addDays, isPlanDate } from "@/lib/dates";
import { countDays, endFor, extendSpan, moveSpan } from "@/lib/span";
import { needsStopAnswer, type StopChoice } from "@/lib/timer";
import type { z } from "zod";
import { loggedByTask, stopAndLog } from "./log";
import type { emailTasksInput } from "./schemas";

export type TaskStatus = Task["status"];

export type NewTaskInput = {
  title: string;
  scheduledFor?: string | null;
  estimateMin?: number | null;
  priority?: 1 | 2 | 3;
  goalId?: string | null;
  planItemId?: string | null;
  projectId?: string | null;
  notes?: string;
  dueDate?: string | null;
  source?: Task["source"];
};

export type TaskPatch = Partial<
  Pick<Task, "title" | "notes" | "priority" | "scheduledFor" | "endDate" | "includeWeekends" | "dueDate" | "estimateMin" | "actualMin" | "goalId" | "planItemId" | "projectId">
>;

function get(db: Db, id: string): Task {
  const t = db.select().from(tasks).where(eq(tasks.id, id)).get();
  if (!t) throw new Error(`Task ${id} not found`);
  return t;
}

function save(db: Db, id: string, values: Partial<Task>): Task {
  return db.update(tasks).set(values).where(eq(tasks.id, id)).returning().get();
}

export function createTask(db: Db, input: NewTaskInput): Task {
  return db
    .insert(tasks)
    .values({ priority: 2, source: "manual", ...input })
    .returning()
    .get();
}

export function createEmailTasks(db: Db, items: z.output<typeof emailTasksInput>, today: string): Task[] {
  return db.transaction((tx) =>
    items.map((i) =>
      tx.insert(tasks).values({ ...i, source: "email", scheduledFor: today }).returning().get(),
    ),
  );
}

const MAX_SPAN_MS = 731 * 86_400_000;

function checkDay(day: string): string {
  if (!isPlanDate(day)) throw new Error("Pick a real day from 2000 to 2199");
  return day;
}

/** The day columns after `patch`. A new start day without an end day moves the task and keeps its length. */
function dayColumns(t: Task, patch: TaskPatch): Partial<Task> {
  const scheduledFor = patch.scheduledFor === undefined ? t.scheduledFor : patch.scheduledFor;
  let endDate = patch.endDate === undefined ? t.endDate : patch.endDate;
  let includeWeekends = patch.includeWeekends ?? t.includeWeekends;
  if (scheduledFor && scheduledFor !== t.scheduledFor) checkDay(scheduledFor);
  if (patch.endDate === undefined && scheduledFor !== t.scheduledFor) {
    endDate = scheduledFor && moveSpan(t, scheduledFor).endDate;
  }
  if (endDate) {
    if (!scheduledFor) throw new Error("An end day needs a start day");
    if (endDate < scheduledFor) throw new Error("The end day is before the start day");
    checkDay(scheduledFor);
    // Days are counted one by one, so a mistyped year would slow every page that shows the task.
    if (Date.parse(endDate) - Date.parse(scheduledFor) > MAX_SPAN_MS) throw new Error("The end day is too far away");
    if (endDate === scheduledFor) endDate = null;
    else if (countDays(scheduledFor, endDate, includeWeekends) === 0) includeWeekends = true;
  }
  const later = t.status !== "done" && t.scheduledFor && scheduledFor && scheduledFor > t.scheduledFor;
  return { scheduledFor, endDate, includeWeekends, movedCount: t.movedCount + (later ? 1 : 0) };
}

export function updateTask(db: Db, id: string, patch: TaskPatch): Task {
  return db.transaction(() => {
    const before = get(db, id);
    const t = save(db, id, { ...patch, ...dayColumns(before, patch) });
    if (t.title !== before.title || t.projectId !== before.projectId) {
      db.update(workLog).set({ title: t.title, projectId: t.projectId }).where(eq(workLog.taskId, id)).run();
    }
    return t;
  });
}

/** Makes the task `days` counted days long, from its start day or else today. */
export function setDuration(db: Db, id: string, days: number, includeWeekends: boolean, today: string): Task {
  const scheduledFor = checkDay(get(db, id).scheduledFor ?? today);
  return updateTask(db, id, { scheduledFor, endDate: endFor(scheduledFor, days, includeWeekends), includeWeekends });
}

export function extendTask(db: Db, id: string, days: number, today: string): Task {
  const t = get(db, id);
  const scheduledFor = checkDay(t.scheduledFor ?? today);
  return updateTask(db, id, { scheduledFor, endDate: extendSpan(t, days, today) });
}

/** `stop` answers the question a long timer raises when the task is finished. */
export function setTaskStatus(db: Db, id: string, status: TaskStatus, nowMs: number, stop?: StopChoice): Task {
  return db.transaction(() => {
    const t = get(db, id);
    if (status !== "done") return save(db, id, { status, completedAt: null });
    if (t.status === "done") return t;
    stopAndLog(db, t, nowMs, stop);
    return save(db, id, { status, completedAt: nowMs });
  });
}

/** Stops and logs any other running timer first. `stop` answers only for a long one, so a late answer cannot cut a newer timer. */
export function startTimer(db: Db, id: string, nowMs: number, stop?: StopChoice): Task {
  return db.transaction(() => {
    const t = get(db, id);
    if (t.status === "done") throw new Error("Task is finished");
    if (t.timerStartedAt != null) return t;
    const running = db.select().from(tasks).where(isNotNull(tasks.timerStartedAt)).all();
    // Several can only be left from before the one-timer rule. One answer cannot be right for two of them.
    const long = running.filter((r) => needsStopAnswer(r.timerStartedAt!, nowMs));
    if (long.length > 1) throw new Error(`Several timers are running. Stop "${long[0].title}" on its own first.`);
    for (const r of running) stopAndLog(db, r, nowMs, long.includes(r) ? stop : undefined);
    return save(db, id, { timerStartedAt: nowMs, status: "in_progress" });
  });
}

export function stopTimer(db: Db, id: string, nowMs: number, stop?: StopChoice): Task {
  stopAndLog(db, get(db, id), nowMs, stop);
  return get(db, id);
}

/** Logs a running timer first. The log rows stay, without a task. */
export function deleteTask(db: Db, id: string, nowMs: number, stop?: StopChoice): void {
  db.transaction(() => {
    const t = db.select().from(tasks).where(eq(tasks.id, id)).get();
    if (t) stopAndLog(db, t, nowMs, stop);
    db.delete(tasks).where(eq(tasks.id, id)).run();
  });
}

const STATUS_ORDER = sql`case ${tasks.status} when 'in_progress' then 0 when 'todo' then 1 else 2 end`;

export function listTasksForDay(db: Db, date: string): Task[] {
  return db
    .select()
    .from(tasks)
    .where(eq(tasks.scheduledFor, date))
    .orderBy(STATUS_ORDER, asc(tasks.priority), asc(tasks.createdAt))
    .all();
}

/** Not-done tasks scheduled before `date`, oldest first: work to carry over. */
export function listUnfinishedBefore(db: Db, date: string): Task[] {
  return db
    .select()
    .from(tasks)
    .where(and(lt(tasks.scheduledFor, date), ne(tasks.status, "done")))
    .orderBy(asc(tasks.scheduledFor), asc(tasks.priority), asc(tasks.createdAt))
    .all();
}

/** Not-done tasks that need attention by `date`: scheduled for it or earlier, or due by it. */
export function countOpenToday(db: Db, date: string): number {
  return db
    .select({ n: sql<number>`count(*)` })
    .from(tasks)
    .where(and(ne(tasks.status, "done"), or(lte(tasks.scheduledFor, date), lte(tasks.dueDate, date))))
    .get()!.n;
}

/** Not-done tasks whose due date is before `date`. */
export function countOverdue(db: Db, date: string): number {
  return db
    .select({ n: sql<number>`count(*)` })
    .from(tasks)
    .where(and(ne(tasks.status, "done"), lt(tasks.dueDate, date)))
    .get()!.n;
}

/** `range` keeps tasks scheduled or due within [from, to] (YYYY-MM-DD, inclusive). */
export function listTasks(db: Db, filter: { status?: TaskStatus; goalId?: string; range?: [string, string] } = {}): Task[] {
  const where: SQL[] = [];
  if (filter.status) where.push(eq(tasks.status, filter.status));
  if (filter.goalId) where.push(eq(tasks.goalId, filter.goalId));
  if (filter.range) {
    const [from, to] = filter.range;
    where.push(or(between(tasks.scheduledFor, from, to), between(tasks.dueDate, from, to))!);
  }
  return db
    .select()
    .from(tasks)
    .where(and(...where))
    .orderBy(STATUS_ORDER, asc(tasks.priority), asc(tasks.createdAt))
    .all();
}

export function dailyStats(db: Db, date: string) {
  const day = listTasksForDay(db, date);
  const done = day.filter((t) => t.status === "done").length;
  const logged = loggedByTask(db);
  return {
    done,
    total: day.length,
    completionPct: day.length ? Math.round((done / day.length) * 100) : 0,
    estimateMin: day.reduce((s, t) => s + (t.estimateMin ?? 0), 0),
    actualMin: day.reduce((s, t) => s + t.actualMin + (logged.get(t.id) ?? 0), 0),
  };
}

export function completionHistory(db: Db, endDate: string, days = 7): { date: string; done: number; total: number }[] {
  const start = addDays(endDate, -(days - 1));
  const rows = db
    .select({
      date: tasks.scheduledFor,
      total: sql<number>`count(*)`,
      done: sql<number>`sum(case when ${tasks.status} = 'done' then 1 else 0 end)`,
    })
    .from(tasks)
    .where(and(gte(tasks.scheduledFor, start), lte(tasks.scheduledFor, endDate)))
    .groupBy(tasks.scheduledFor)
    .all();
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    const r = byDate.get(date);
    return { date, done: Number(r?.done ?? 0), total: Number(r?.total ?? 0) };
  });
}
