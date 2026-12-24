import { and, gte, lt } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { taskSteps, type Task } from "@/server/db/schema";
import { addDays, dayStartMs } from "@/lib/dates";
import { spanState } from "@/lib/span";
import { loggedByTask, splitByDay, totalLogged } from "./log";
import { listTasks } from "./service";

/** A Kuala Lumpur day with its first moment and the first moment after it. */
type Day = { day: string; from: number; to: number };

const dayOf = (day: string): Day => ({ day, from: dayStartMs(day), to: dayStartMs(addDays(day, 1)) });

const finishedBefore = (t: Task, ms: number) => t.status === "done" && (t.completedAt ?? 0) < ms;

const finishedOn = (t: Task, d: Day) => finishedBefore(t, d.to) && !finishedBefore(t, d.from);

function inPlan(t: Task, d: Day): boolean {
  if (!t.endDate) return t.scheduledFor === d.day;
  if (finishedBefore(t, d.from)) return false;
  const { kind } = spanState(t, d.day);
  return kind === "day" || kind === "over";
}

/** One-day tasks planned for `day`, plus multi-day tasks running or over on it, until the day they are finished. */
export function dayPlan(db: Db, day: string): Task[] {
  const d = dayOf(day);
  return listTasks(db).filter((t) => inPlan(t, d));
}

/** The plan, plus other tasks finished today, running, or with time logged today. */
export function shownToday(db: Db, today: string): Task[] {
  const d = dayOf(today);
  const logged = loggedByTask(db, { from: today, to: today });
  return listTasks(db).filter((t) => inPlan(t, d) || finishedOn(t, d) || t.timerStartedAt != null || logged.has(t.id));
}

export function dayStats(
  db: Db,
  day: string,
  nowMs: number,
): { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number } {
  const d = dayOf(day);
  const all = listTasks(db);
  const plan = all.filter((t) => inPlan(t, d));
  const loggedBefore = loggedByTask(db, { to: addDays(day, -1) });
  const worked = new Set(loggedByTask(db, { from: day, to: day }).keys());
  const stepsDone = db.select({ taskId: taskSteps.taskId }).from(taskSteps).where(and(gte(taskSteps.doneAt, d.from), lt(taskSteps.doneAt, d.to))).all();
  for (const s of stepsDone) worked.add(s.taskId);

  let complete = 0;
  let estimateMin = 0;
  for (const t of plan) {
    const span = spanState(t, day);
    const daysLeft = span.kind === "day" ? span.of - span.n + 1 : 1;
    // Progress is enough before the last day. Otherwise a week-long task would keep every day incomplete.
    if (finishedBefore(t, d.to) || (daysLeft > 1 && worked.has(t.id))) complete++;
    estimateMin += Math.max(0, (t.estimateMin ?? 0) - t.actualMin - (loggedBefore.get(t.id) ?? 0)) / daysLeft;
  }
  const running = all
    .flatMap((t) => (t.timerStartedAt == null ? [] : splitByDay(t.timerStartedAt, nowMs)))
    .filter((p) => p.day === day)
    .reduce((sum, p) => sum + p.minutes, 0);

  return {
    done: all.filter((t) => finishedOn(t, d)).length,
    total: plan.length,
    completionPct: plan.length ? Math.round((complete / plan.length) * 100) : 0,
    estimateMin: Math.round(estimateMin),
    actualMin: totalLogged(db, day) + running,
  };
}

/** Finished and planned tasks per day, oldest first. Past days use the tasks as they are now. */
export function dayHistory(db: Db, endDay: string, days = 7): { date: string; done: number; total: number }[] {
  const all = listTasks(db);
  return Array.from({ length: days }, (_, i) => {
    const d = dayOf(addDays(endDay, i - days + 1));
    return { date: d.day, done: all.filter((t) => finishedOn(t, d)).length, total: all.filter((t) => inPlan(t, d)).length };
  });
}
