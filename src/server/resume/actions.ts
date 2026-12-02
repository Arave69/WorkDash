"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { bulletInput, bulletPatchInput, educationInput, experienceInput, profileInput } from "./schemas";
import * as svc from "./service";

const refresh = () => revalidatePath("/resume");

export async function saveProfileAction(input: z.input<typeof profileInput>) {
  await requireSession();
  svc.upsertProfile(getDb(), profileInput.parse(input));
  refresh();
}

export async function saveExperienceAction(id: string | null, input: z.input<typeof experienceInput>) {
  await requireSession();
  const data = experienceInput.parse(input);
  if (id) svc.updateExperience(getDb(), idInput.parse(id), data);
  else svc.createExperience(getDb(), data);
  refresh();
}

export async function deleteExperienceAction(id: string) {
  await requireSession();
  svc.deleteExperience(getDb(), idInput.parse(id));
  refresh();
}

export async function saveEducationAction(id: string | null, input: z.input<typeof educationInput>) {
  await requireSession();
  const data = educationInput.parse(input);
  if (id) svc.updateEducation(getDb(), idInput.parse(id), data);
  else svc.createEducation(getDb(), data);
  refresh();
}

export async function deleteEducationAction(id: string) {
  await requireSession();
  svc.deleteEducation(getDb(), idInput.parse(id));
  refresh();
}

export async function createBulletAction(input: z.input<typeof bulletInput>) {
  await requireSession();
  svc.createBullet(getDb(), bulletInput.parse(input));
  refresh();
}

export async function updateBulletAction(id: string, patch: z.input<typeof bulletPatchInput>) {
  await requireSession();
  svc.updateBullet(getDb(), idInput.parse(id), bulletPatchInput.parse(patch));
  refresh();
}

export async function deleteBulletAction(id: string) {
  await requireSession();
  svc.deleteBullet(getDb(), idInput.parse(id));
  refresh();
}

export async function reorderBulletsAction(experienceId: string | null, orderedIds: string[]) {
  await requireSession();
  svc.reorderBullets(getDb(), idInput.nullable().parse(experienceId), z.array(idInput).max(200).parse(orderedIds));
  refresh();
}
