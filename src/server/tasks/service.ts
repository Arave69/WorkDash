import { and, asc, between, eq, gte, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { tasks, type Task } from "@/server/db/schema";
import { addDays, isPlanDate } from "@/lib/dates";
import { countDays, endFor, extendSpan, moveSpan } from "@/lib/span";
import type { z } from "zod";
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

/** Minutes of a running timer, folded into actualMin, timer cleared. */
function timerStop(t: Task, nowMs: number): Partial<Task> {
  if (t.timerStartedAt == null) return {};
  const elapsed = Math.max(0, Math.round((nowMs - t.timerStartedAt) / 60_000));
  return { actualMin: t.actualMin + elapsed, timerStartedAt: null };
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
  return save(db, id, { ...patch, ...dayColumns(get(db, id), patch) });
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

export function setTaskStatus(db: Db, id: string, status: TaskStatus, nowMs: number): Task {
  const t = get(db, id);
  if (status === "done") return save(db, id, { ...timerStop(t, nowMs), status, completedAt: nowMs });
  return save(db, id, { status, completedAt: null });
}

export function startTimer(db: Db, id: string, nowMs: number): Task {
  const t = get(db, id);
  if (t.timerStartedAt != null) return t;
  return save(db, id, { timerStartedAt: nowMs, status: t.status === "todo" ? "in_progress" : t.status });
}

export function stopTimer(db: Db, id: string, nowMs: number): Task {
  const t = get(db, id);
  return t.timerStartedAt == null ? t : save(db, id, timerStop(t, nowMs));
}

// nowMs kept in the signature so a later audit log can record when; deleting
// discards any running timer along with the row.
export function deleteTask(db: Db, id: string, _nowMs: number): void {
  db.delete(tasks).where(eq(tasks.id, id)).run();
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
  return {
    done,
    total: day.length,
    completionPct: day.length ? Math.round((done / day.length) * 100) : 0,
    estimateMin: day.reduce((s, t) => s + (t.estimateMin ?? 0), 0),
    actualMin: day.reduce((s, t) => s + t.actualMin, 0),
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
