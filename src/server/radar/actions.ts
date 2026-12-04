"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { todayKL } from "@/lib/dates";
import { feedInput } from "./schemas";
import * as svc from "./service";

function refresh() {
  revalidatePath("/radar");
  revalidatePath("/tasks");
  revalidatePath("/goals");
}

export async function saveItemAsTaskAction(id: string) {
  await requireSession();
  svc.saveItemAsTask(getDb(), idInput.parse(id), todayKL());
  refresh();
}

export async function makeGoalFromItemAction(id: string) {
  await requireSession();
  svc.makeGoalFromItem(getDb(), idInput.parse(id));
  refresh();
}

export async function dismissItemAction(id: string) {
  await requireSession();
  svc.dismissItem(getDb(), idInput.parse(id));
  refresh();
}

export async function addFeedAction(input: z.input<typeof feedInput>) {
  await requireSession();
  svc.addFeed(getDb(), feedInput.parse(input));
  refresh();
}

export async function setFeedEnabledAction(id: string, enabled: boolean) {
  await requireSession();
  svc.setFeedEnabled(getDb(), idInput.parse(id), enabled);
  refresh();
}

export async function deleteFeedAction(id: string) {
  await requireSession();
  svc.deleteFeed(getDb(), idInput.parse(id));
  refresh();
}
