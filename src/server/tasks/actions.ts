"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { todayKL } from "@/lib/dates";
import { parseQuickAdd } from "./quickAdd";
import * as svc from "./service";
import { idInput as id, taskPatchInput } from "./schemas";

function refresh() {
  revalidatePath("/");
  revalidatePath("/tasks");
  revalidatePath("/goals");
}

/** Returns an error message, or null on success. */
export async function quickAddAction(text: string, scheduleToday: boolean, goalId?: string): Promise<string | null> {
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
  });
  refresh();
  return null;
}

export async function updateTaskAction(taskId: string, patch: z.input<typeof taskPatchInput>) {
  svc.updateTask(getDb(), id.parse(taskId), taskPatchInput.parse(patch));
  refresh();
}

export async function setTaskStatusAction(taskId: string, status: svc.TaskStatus) {
  svc.setTaskStatus(getDb(), id.parse(taskId), z.enum(["todo", "in_progress", "done"]).parse(status), Date.now());
  refresh();
}

export async function startTimerAction(taskId: string) {
  svc.startTimer(getDb(), id.parse(taskId), Date.now());
  refresh();
}

export async function stopTimerAction(taskId: string) {
  svc.stopTimer(getDb(), id.parse(taskId), Date.now());
  refresh();
}

export async function deleteTaskAction(taskId: string) {
  svc.deleteTask(getDb(), id.parse(taskId), Date.now());
  refresh();
}
