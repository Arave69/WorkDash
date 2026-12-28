import { and, asc, between, isNotNull, max } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { dayLogs, projects, workLog, type Task, type WorkLog } from "@/server/db/schema";
import { finishedOn, stepsDone } from "@/server/tasks/day";
import { listTasks } from "@/server/tasks/service";
import { addDays, dayStartMs, todayKL } from "@/lib/dates";
import { listNotes, type Note } from "./notes";

/** `task` is null when the task was deleted. */
export type DoneItem = {
  task: Task | null;
  title: string;
  projectName: string | null;
  finished: boolean;
  minutes: number;
  steps: string[];
  logs: WorkLog[];
};

export type RangeLog = {
  totalMin: number;
  finished: { id: string; title: string; day: string }[];
  steps: { text: string; title: string; day: string }[];
  learnings: Note[];
  results: Note[];
  projects: { id: string | null; name: string | null; personal: boolean; minutes: number }[];
  days: { day: string; minutes: number; finished: number; notes: number; wrapped: boolean }[];
};

export type Hit = { kind: "task" | "learning" | "result"; text: string; url: string | null; day: string | null };

const moments = (from: string, to: string) => ({ from: dayStartMs(from), to: dayStartMs(addDays(to, 1)) });

const dayAt = (ms: number) => todayKL(new Date(ms));

const total = (logs: WorkLog[]) => logs.reduce((sum, l) => sum + l.minutes, 0);

function readLogs(db: Db, from: string, to: string): WorkLog[] {
  return db.select().from(workLog).where(between(workLog.day, from, to)).orderBy(asc(workLog.day), asc(workLog.createdAt)).all();
}

/** Finds the project of a task or log row: the live one, or else the kept name of a deleted one. */
function projectFinder(db: Db) {
  const live = new Map(db.select().from(projects).all().map((p) => [p.id, p]));
  return (of: { projectId: string | null; projectName?: string | null }): { id: string | null; name: string | null; personal: boolean } => {
    const p = of.projectId ? live.get(of.projectId) : undefined;
    return p ? { id: p.id, name: p.name, personal: p.isPersonal } : { id: null, name: of.projectName ?? null, personal: false };
  };
}

/** Tasks finished, worked on or with a step finished on `day`. Finished first, then most minutes. */
export function dayDone(db: Db, day: string): DoneItem[] {
  const range = moments(day, day);
  const projectOf = projectFinder(db);
  const logs = readLogs(db, day, day);
  const logsOf = Map.groupBy(logs, (l) => l.taskId);
  const stepsOf = Map.groupBy(stepsDone(db, range), (s) => s.taskId);
  const items: DoneItem[] = [];
  for (const task of listTasks(db)) {
    const own = logsOf.get(task.id) ?? [];
    const steps = (stepsOf.get(task.id) ?? []).map((s) => s.text);
    const finished = finishedOn(task, range);
    if (!finished && !own.length && !steps.length) continue;
    const projectName = projectOf(task).name ?? own.find((l) => l.projectName)?.projectName ?? null;
    items.push({ task, title: task.title, projectName, finished, minutes: total(own), steps, logs: own });
  }
  for (const own of Map.groupBy(logsOf.get(null) ?? [], (l) => JSON.stringify([l.title, projectOf(l)])).values()) {
    items.push({ task: null, title: own[0].title, projectName: projectOf(own[0]).name, finished: false, minutes: total(own), steps: [], logs: own });
  }
  return items.sort((a, b) => Number(b.finished) - Number(a.finished) || b.minutes - a.minutes);
}

/** Everything from `from` to `to`, both included. Lists are newest first, `days` is oldest first. */
export function rangeLog(db: Db, from: string, to: string): RangeLog {
  const range = moments(from, to);
  const projectOf = projectFinder(db);
  const logs = readLogs(db, from, to);
  const notes = listNotes(db, { from, to });
  const all = listTasks(db);
  const titles = new Map(all.map((t) => [t.id, t.title]));
  const finished = all
    .filter((t) => finishedOn(t, range))
    .sort((a, b) => b.completedAt! - a.completedAt!)
    .map((t) => ({ id: t.id, title: t.title, day: dayAt(t.completedAt!) }));
  const wrapped = new Set(
    db.select({ day: dayLogs.day }).from(dayLogs).where(and(between(dayLogs.day, from, to), isNotNull(dayLogs.wrappedAt))).all().map((d) => d.day),
  );
  const days: RangeLog["days"] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const on = (x: { day: string }) => x.day === day;
    days.push({ day, minutes: total(logs.filter(on)), finished: finished.filter(on).length, notes: notes.filter(on).length, wrapped: wrapped.has(day) });
  }
  return {
    totalMin: total(logs),
    finished,
    steps: stepsDone(db, range).reverse().map((s) => ({ text: s.text, title: titles.get(s.taskId)!, day: dayAt(s.doneAt!) })),
    learnings: notes.filter((n) => n.kind === "learning"),
    results: notes.filter((n) => n.kind === "result"),
    projects: [...Map.groupBy(logs, (l) => JSON.stringify(projectOf(l))).values()]
      .map((own) => ({ ...projectOf(own[0]), minutes: total(own) }))
      .sort((a, b) => b.minutes - a.minutes),
    days,
  };
}

export const SEARCH_LIMIT = 100;

/** Task titles, and the text and link of notes, over all time. Newest first, tasks without a day last. */
export function searchLog(db: Db, q: string): Hit[] {
  const find = q.trim().toLowerCase();
  if (!find) return [];
  // Matched in JS for the same reason as in listProjects: SQLite only folds ASCII case.
  const has = (s: string | null) => !!s && s.toLowerCase().includes(find);
  const task = (text: string, day: string | null): Hit => ({ kind: "task", text, url: null, day });
  const logged = db
    .select({ taskId: workLog.taskId, title: workLog.title, day: max(workLog.day) })
    .from(workLog)
    .groupBy(workLog.taskId, workLog.title)
    .all();
  const lastLogged = new Map(logged.map((l) => [l.taskId, l.day]));
  const hits = [
    ...listTasks(db)
      .filter((t) => has(t.title))
      .map((t) => {
        const days = [lastLogged.get(t.id), t.completedAt === null ? null : dayAt(t.completedAt)];
        return task(t.title, days.filter((d) => d != null).sort().at(-1) ?? null);
      }),
    ...logged.filter((l) => l.taskId === null && has(l.title)).map((l) => task(l.title, l.day)),
    ...listNotes(db)
      .filter((n) => has(n.text) || has(n.url))
      .map((n): Hit => ({ kind: n.kind, text: n.text, url: n.url, day: n.day })),
  ];
  return hits.sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "")).slice(0, SEARCH_LIMIT);
}
