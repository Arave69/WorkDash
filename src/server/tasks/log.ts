import { and, desc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { tasks, workLog, type Task, type WorkLog } from "@/server/db/schema";
import { addDays, dayStartMs, todayKL } from "@/lib/dates";
import { needsStopAnswer, type StopChoice } from "@/lib/timer";

/** Thrown instead of saving a timer that was probably forgotten. The owner must say when they stopped. */
export class TimerQuestion extends Error {
  constructor(
    readonly taskId: string,
    readonly title: string,
    readonly startedAt: number,
  ) {
    super(`When did you stop "${title}"?`);
  }
}

/** The stretch cut at each Kuala Lumpur midnight. Empty when it is under a minute. */
export function splitByDay(startMs: number, endMs: number): { day: string; minutes: number; startedAt: number; endedAt: number }[] {
  const parts = [];
  if (endMs - startMs < 60_000) return [];
  for (let from = startMs; from < endMs; ) {
    const day = todayKL(new Date(from));
    const to = Math.min(endMs, dayStartMs(addDays(day, 1)));
    const minutes = Math.round((to - from) / 60_000);
    if (minutes > 0) parts.push({ day, minutes, startedAt: from, endedAt: to });
    from = to;
  }
  return parts;
}

/** Clears the task's timer and logs its time. Returns the minutes logged. */
export function stopAndLog(db: Db, task: Task, nowMs: number, stop?: StopChoice): number {
  const start = task.timerStartedAt;
  if (start == null) return 0;
  // A late answer, sent after the timer was stopped and started again elsewhere, must not touch the new stretch.
  const at = stop?.startedAt === start ? stop.at : undefined;
  if (at === undefined && needsStopAnswer(start, nowMs)) throw new TimerQuestion(task.id, task.title, start);
  if (at != null && at < start) throw new Error("The stop time is before the start");
  if (at != null && at > nowMs) throw new Error("The stop time is in the future");
  const end = at === undefined ? nowMs : (at ?? start);
  return db.transaction((tx) => {
    // Matching the start time means a stretch that was already stopped is never logged again.
    const t = tx
      .update(tasks)
      .set({ timerStartedAt: null })
      .where(and(eq(tasks.id, task.id), eq(tasks.timerStartedAt, start)))
      .returning()
      .get();
    if (!t) return 0;
    const parts = splitByDay(start, end);
    for (const p of parts) tx.insert(workLog).values({ ...p, taskId: t.id, projectId: t.projectId, title: t.title }).run();
    return parts.reduce((sum, p) => sum + p.minutes, 0);
  });
}

/** Time worked without a timer. */
export function addLog(db: Db, taskId: string, input: { day: string; minutes: number }): WorkLog {
  const t = db.select().from(tasks).where(eq(tasks.id, taskId)).get();
  if (!t) throw new Error(`Task ${taskId} not found`);
  return db
    .insert(workLog)
    .values({ ...input, taskId, projectId: t.projectId, title: t.title })
    .returning()
    .get();
}

/** Clears the start and end times, because they no longer match the row. */
export function updateLog(db: Db, id: string, patch: { day?: string; minutes?: number }): WorkLog {
  const row = db
    .update(workLog)
    .set({ ...patch, startedAt: null, endedAt: null })
    .where(eq(workLog.id, id))
    .returning()
    .get();
  if (!row) throw new Error(`Log entry ${id} not found`);
  return row;
}

export function deleteLog(db: Db, id: string): void {
  db.delete(workLog).where(eq(workLog.id, id)).run();
}

/** Newest day first. */
export function listLog(db: Db, taskId: string): WorkLog[] {
  return db.select().from(workLog).where(eq(workLog.taskId, taskId)).orderBy(desc(workLog.day), desc(workLog.createdAt)).all();
}

/** All logged minutes, or those of one day. Deleted tasks included. */
export function totalLogged(db: Db, day?: string): number {
  return db.select({ n: sql<number>`coalesce(sum(${workLog.minutes}), 0)` }).from(workLog).where(day ? eq(workLog.day, day) : undefined).get()!.n;
}

/** Logged minutes per task id, for days `from` to `to` inclusive. Time of deleted tasks is left out. */
export function loggedByTask(db: Db, range: { from?: string; to?: string } = {}): Map<string, number> {
  const rows = db
    .select({ taskId: workLog.taskId, minutes: sql<number>`sum(${workLog.minutes})` })
    .from(workLog)
    .where(
      and(
        isNotNull(workLog.taskId),
        range.from ? gte(workLog.day, range.from) : undefined,
        range.to ? lte(workLog.day, range.to) : undefined,
      ),
    )
    .groupBy(workLog.taskId)
    .all();
  return new Map(rows.map((r) => [r.taskId!, r.minutes]));
}
