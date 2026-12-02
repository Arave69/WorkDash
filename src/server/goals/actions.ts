"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { goalInput, goalPatchInput } from "./schemas";
import * as svc from "./service";

function refresh() {
  revalidatePath("/");
  revalidatePath("/goals");
  revalidatePath("/tasks");
}

export async function createGoalAction(input: z.input<typeof goalInput>) {
  await requireSession();
  svc.createGoal(getDb(), goalInput.parse(input));
  refresh();
}

export async function updateGoalAction(id: string, patch: z.input<typeof goalPatchInput>) {
  await requireSession();
  svc.updateGoal(getDb(), idInput.parse(id), goalPatchInput.parse(patch));
  refresh();
}

export async function deleteGoalAction(id: string) {
  await requireSession();
  svc.deleteGoal(getDb(), idInput.parse(id));
  refresh();
}

export async function unlinkTaskAction(taskId: string) {
  await requireSession();
  svc.linkTaskToGoal(getDb(), idInput.parse(taskId), null);
  refresh();
}
