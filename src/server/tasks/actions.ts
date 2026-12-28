"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, type Db } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { todayKL } from "@/lib/dates";
import type { StopChoice } from "@/lib/timer";
import * as log from "./log";
import { parseQuickAdd } from "./quickAdd";
import * as svc from "./service";
import * as steps from "./steps";
import { withDetails, type TaskView } from "./view";
import { emailTasksInput, idInput as id, logInput, logPatchInput, stepText, stopInput, taskPatchInput } from "./schemas";

function refresh() {
  revalidatePath("/");
  revalidatePath("/tasks");
  revalidatePath("/goals");
  revalidatePath("/projects/[id]", "page");
  revalidatePath("/log");
  revalidatePath("/log/[day]", "page");
}

/** Returns an error message, or null on success. */
export async function quickAddAction(text: string, scheduleToday: boolean, goalId?: string, projectId?: string): Promise<string | null> {
  await requireSession();
  let parsed;
  try {
    parsed = parseQuickAdd(z.string().max(300).parse(text));
  } catch {
    return "Type a task title (optionally end with ~30m, ~1h or ~1h30m).";
  }
  svc.createTask(getDb(), {
    ...parsed,
    scheduledFor: scheduleToday ? todayKL() : null,
    goalId: goalId ? id.parse(goalId) : null,
    projectId: projectId ? id.parse(projectId) : null,
  });
  refresh();
  return null;
}

export async function createEmailTasksAction(items: unknown): Promise<string | null> {
  await requireSession();
  const parsed = emailTasksInput.safeParse(items);
  if (!parsed.success) return "Those tasks couldn't be added. Paste Gemini's reply again.";
  svc.createEmailTasks(getDb(), parsed.data, todayKL());
  refresh();
  return null;
}

export async function updateTaskAction(taskId: string, patch: z.input<typeof taskPatchInput>) {
  await requireSession();
  svc.updateTask(getDb(), id.parse(taskId), taskPatchInput.parse(patch));
  refresh();
}

export async function setDurationAction(taskId: string, days: number, includeWeekends: boolean) {
  await requireSession();
  svc.setDuration(getDb(), id.parse(taskId), z.number().int().min(1).max(365).parse(days), z.boolean().parse(includeWeekends), todayKL());
  refresh();
}

export async function extendTaskAction(taskId: string, days: number) {
  await requireSession();
  svc.extendTask(getDb(), id.parse(taskId), z.number().int().min(1).max(31).parse(days), todayKL());
  refresh();
}

/** `logged` is null when a stop found no timer running. */
export type TimerResult =
  | { ok: true; logged: number | null }
  | { ok: false; question: { taskId: string; title: string; startedAt: number } }
  | { ok: false; error: string };

function timerResult(change: (db: Db) => unknown): TimerResult {
  const db = getDb();
  try {
    // Compared in one transaction, so `logged` is exactly what this change added, for whichever task.
    const logged = db.transaction(() => {
      const before = log.totalLogged(db);
      change(db);
      return log.totalLogged(db) - before;
    });
    refresh();
    return { ok: true, logged };
  } catch (e) {
    if (e instanceof log.TimerQuestion) return { ok: false, question: { taskId: e.taskId, title: e.title, startedAt: e.startedAt } };
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function setTaskStatusAction(taskId: string, status: svc.TaskStatus, stop?: StopChoice): Promise<TimerResult> {
  await requireSession();
  const [task, to, answer] = [id.parse(taskId), z.enum(["todo", "in_progress", "done"]).parse(status), stopInput.parse(stop)];
  return timerResult((db) => svc.setTaskStatus(db, task, to, Date.now(), answer));
}

export async function startTimerAction(taskId: string, stop?: StopChoice): Promise<TimerResult> {
  await requireSession();
  const [task, answer] = [id.parse(taskId), stopInput.parse(stop)];
  return timerResult((db) => svc.startTimer(db, task, Date.now(), answer));
}

export async function stopTimerAction(taskId: string, stop?: StopChoice): Promise<TimerResult> {
  await requireSession();
  const [task, answer] = [id.parse(taskId), stopInput.parse(stop)];
  let running = false;
  const r = timerResult((db) => {
    running = svc.runningTasks(db).some((t) => t.id === task);
    svc.stopTimer(db, task, Date.now(), answer);
  });
  return r.ok && !running ? { ...r, logged: null } : r;
}

/** For the "Still working?" reminder: stops only the timer it asked about, never a newer one. Returns the task as it is now. */
export async function stopAskedTimerAction(taskId: string, stop: StopChoice): Promise<(Extract<TimerResult, { ok: true }> & { task: TaskView }) | Extract<TimerResult, { ok: false }>> {
  await requireSession();
  const [task, answer] = [id.parse(taskId), stopInput.unwrap().parse(stop)];
  let view!: TaskView;
  const r = timerResult((db) => {
    if (!svc.runningTasks(db).some((t) => t.id === task && t.timerStartedAt === answer.startedAt)) throw new Error("That timer is no longer running. Nothing was changed.");
    [view] = withDetails(db, [svc.stopTimer(db, task, Date.now(), answer)], todayKL());
  });
  return r.ok ? { ...r, task: view } : r;
}

export async function deleteTaskAction(taskId: string, stop?: StopChoice): Promise<TimerResult> {
  await requireSession();
  const [task, answer] = [id.parse(taskId), stopInput.parse(stop)];
  return timerResult((db) => svc.deleteTask(db, task, Date.now(), answer));
}

/** Returns an error message, or null on success. */
export async function addLogAction(taskId: string, input: z.input<typeof logInput>): Promise<string | null> {
  await requireSession();
  const parsed = logInput.safeParse(input);
  if (!parsed.success) return parsed.error.issues[0].message;
  log.addLog(getDb(), id.parse(taskId), parsed.data);
  refresh();
  return null;
}

/** Returns an error message, or null on success. */
export async function updateLogAction(logId: string, patch: z.input<typeof logPatchInput>): Promise<string | null> {
  await requireSession();
  const parsed = logPatchInput.safeParse(patch);
  if (!parsed.success) return parsed.error.issues[0].message;
  log.updateLog(getDb(), id.parse(logId), parsed.data);
  refresh();
  return null;
}

export async function deleteLogAction(logId: string) {
  await requireSession();
  log.deleteLog(getDb(), id.parse(logId));
  refresh();
}

export async function listLogAction(taskId: string) {
  await requireSession();
  const [db, task] = [getDb(), id.parse(taskId)];
  return { rows: log.listLog(db, task), earlier: svc.earlierMinutes(db, task) };
}

/** Returns an error message, or null on success. */
function stepResult(change: (db: Db) => unknown): string | null {
  try {
    change(getDb());
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  refresh();
  return null;
}

export async function addStepAction(taskId: string, text: string, done: boolean): Promise<string | null> {
  await requireSession();
  const parsed = stepText.safeParse(text);
  if (!parsed.success) return parsed.error.issues[0].message;
  const [task, finished] = [id.parse(taskId), z.boolean().parse(done)];
  return stepResult((db) => steps.addStep(db, task, parsed.data, finished ? Date.now() : null));
}

export async function renameStepAction(stepId: string, text: string): Promise<string | null> {
  await requireSession();
  const parsed = stepText.safeParse(text);
  if (!parsed.success) return parsed.error.issues[0].message;
  const step = id.parse(stepId);
  return stepResult((db) => steps.renameStep(db, step, parsed.data));
}

export async function setStepDoneAction(stepId: string, done: boolean): Promise<string | null> {
  await requireSession();
  const [step, finished] = [id.parse(stepId), z.boolean().parse(done)];
  return stepResult((db) => steps.setStepDone(db, step, finished, Date.now()));
}

export async function moveStepAction(stepId: string, dir: "up" | "down"): Promise<string | null> {
  await requireSession();
  const [step, to] = [id.parse(stepId), z.enum(["up", "down"]).parse(dir)];
  return stepResult((db) => steps.moveStep(db, step, to));
}

export async function deleteStepAction(stepId: string): Promise<string | null> {
  await requireSession();
  const step = id.parse(stepId);
  return stepResult((db) => steps.deleteStep(db, step));
}
