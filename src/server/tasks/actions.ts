"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { todayKL } from "@/lib/dates";
import { parseQuickAdd } from "./quickAdd";
import * as svc from "./service";
import { emailTasksInput, idInput as id, taskPatchInput } from "./schemas";

function refresh() {
  revalidatePath("/");
  revalidatePath("/tasks");
  revalidatePath("/goals");
  revalidatePath("/projects/[id]", "page");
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

export async function setTaskStatusAction(taskId: string, status: svc.TaskStatus) {
  await requireSession();
  svc.setTaskStatus(getDb(), id.parse(taskId), z.enum(["todo", "in_progress", "done"]).parse(status), Date.now());
  refresh();
}

export async function startTimerAction(taskId: string) {
  await requireSession();
  svc.startTimer(getDb(), id.parse(taskId), Date.now());
  refresh();
}

export async function stopTimerAction(taskId: string) {
  await requireSession();
  svc.stopTimer(getDb(), id.parse(taskId), Date.now());
  refresh();
}

export async function deleteTaskAction(taskId: string) {
  await requireSession();
  svc.deleteTask(getDb(), id.parse(taskId), Date.now());
  refresh();
}
