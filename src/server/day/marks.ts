import { and, eq, gte, lt, max, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { dayLogs, tasks, workLog } from "@/server/db/schema";
import { totalLogged } from "@/server/tasks/log";
import { addDays, dayStartMs, todayKL } from "@/lib/dates";
import type { DayState } from "@/lib/remind";

/** The first time is kept. */
function mark(db: Db, day: string, column: "plannedAt" | "wrappedAt", nowMs: number): void {
  db.insert(dayLogs)
    .values({ day, [column]: nowMs })
    .onConflictDoUpdate({ target: dayLogs.day, set: { [column]: sql`coalesce(${dayLogs[column]}, ${nowMs})` } })
    .run();
}

export function markPlanned(db: Db, day: string, nowMs: number): void {
  mark(db, day, "plannedAt", nowMs);
}

export function markWrapped(db: Db, day: string, nowMs: number): void {
  mark(db, day, "wrappedAt", nowMs);
}

export function getMarks(db: Db, day: string): { plannedAt: number | null; wrappedAt: number | null } {
  const row = db.select().from(dayLogs).where(eq(dayLogs.day, day)).get();
  return { plannedAt: row?.plannedAt ?? null, wrappedAt: row?.wrappedAt ?? null };
}

/** The latest day before `today` with logged time or a finished task, or null when that day is wrapped. */
export function lastOpenDay(db: Db, today: string): string | null {
  const logged = db.select({ day: max(workLog.day) }).from(workLog).where(lt(workLog.day, today)).get()!.day;
  const finished = db
    .select({ ms: max(tasks.completedAt) })
    .from(tasks)
    .where(and(eq(tasks.status, "done"), lt(tasks.completedAt, dayStartMs(today))))
    .get()!.ms;
  const day = [logged, finished === null ? null : todayKL(new Date(finished))].filter((d) => d !== null).sort().at(-1);
  return day && getMarks(db, day).wrappedAt === null ? day : null;
}

/** What the reminders need to know. */
export function dayState(db: Db, today: string): DayState {
  const { plannedAt, wrappedAt } = getMarks(db, today);
  const finished = db
    .select({ id: tasks.id })
    .from(tasks)
    .where(and(eq(tasks.status, "done"), gte(tasks.completedAt, dayStartMs(today)), lt(tasks.completedAt, dayStartMs(addDays(today, 1)))))
    .get();
  return {
    today,
    planned: plannedAt !== null,
    wrapped: wrappedAt !== null,
    worked: !!finished || totalLogged(db, today) > 0,
    lastOpen: lastOpenDay(db, today),
  };
}
