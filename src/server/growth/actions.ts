"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { planItemInput, planItemPatchInput } from "./schemas";
import * as svc from "./service";

function refresh() {
  revalidatePath("/growth");
  revalidatePath("/resume");
  revalidatePath("/tasks");
}

export async function createPlanItemAction(input: z.input<typeof planItemInput>) {
  await requireSession();
  svc.createPlanItem(getDb(), planItemInput.parse(input));
  refresh();
}

export async function updatePlanItemAction(id: string, patch: z.input<typeof planItemPatchInput>) {
  await requireSession();
  svc.updatePlanItem(getDb(), idInput.parse(id), planItemPatchInput.parse(patch), Date.now());
  refresh();
}

export async function deletePlanItemAction(id: string) {
  await requireSession();
  svc.deletePlanItem(getDb(), idInput.parse(id));
  refresh();
}
