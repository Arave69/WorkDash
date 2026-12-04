"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { deleteLab } from "./service";

export async function deleteLabAction(id: string) {
  await requireSession();
  deleteLab(getDb(), idInput.parse(id));
  revalidatePath("/lab");
}
