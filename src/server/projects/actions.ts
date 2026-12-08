"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { requireSession } from "@/server/auth/require";
import { idInput } from "@/server/tasks/schemas";
import { entryInput, linkInput, projectInput, projectPatchInput, tagNamesInput } from "./schemas";
import { projectMarkdown } from "./export";
import * as svc from "./service";

function refresh() {
  revalidatePath("/projects");
  revalidatePath("/projects/[id]", "page");
  revalidatePath("/tasks");
  revalidatePath("/resume");
  revalidatePath("/");
}

export async function createProjectAction(input: z.input<typeof projectInput>) {
  await requireSession();
  const p = svc.createProject(getDb(), projectInput.parse(input));
  refresh();
  return { id: p.id };
}

export async function updateProjectAction(id: string, patch: z.input<typeof projectPatchInput>) {
  await requireSession();
  svc.updateProject(getDb(), idInput.parse(id), projectPatchInput.parse(patch));
  refresh();
}

export async function deleteProjectAction(id: string) {
  await requireSession();
  svc.deleteProject(getDb(), idInput.parse(id));
  refresh();
}

export async function addEntryAction(projectId: string, input: z.input<typeof entryInput>) {
  await requireSession();
  svc.addEntry(getDb(), idInput.parse(projectId), entryInput.parse(input));
  refresh();
}

export async function updateEntryAction(id: string, patch: { text?: string; solution?: string | null }) {
  await requireSession();
  const parsed = entryInput.pick({ text: true, solution: true }).partial().parse(patch);
  svc.updateEntry(getDb(), idInput.parse(id), parsed);
  refresh();
}

export async function deleteEntryAction(id: string) {
  await requireSession();
  svc.deleteEntry(getDb(), idInput.parse(id));
  refresh();
}

export async function moveEntryAction(id: string, dir: "up" | "down") {
  await requireSession();
  svc.moveEntry(getDb(), idInput.parse(id), z.enum(["up", "down"]).parse(dir));
  refresh();
}

export async function addLinkAction(projectId: string, input: z.input<typeof linkInput>) {
  await requireSession();
  svc.addLink(getDb(), idInput.parse(projectId), linkInput.parse(input));
  refresh();
}

export async function deleteLinkAction(id: string) {
  await requireSession();
  svc.deleteLink(getDb(), idInput.parse(id));
  refresh();
}

export async function setTagsAction(projectId: string, names: string[]) {
  await requireSession();
  svc.setProjectTags(getDb(), idInput.parse(projectId), tagNamesInput.parse(names));
  refresh();
}

export async function startFromAction(sourceId: string, name: string) {
  await requireSession();
  const p = svc.startFrom(getDb(), idInput.parse(sourceId), projectInput.shape.name.parse(name));
  refresh();
  return { id: p.id };
}

/** Read-only: the "Draft resume bullets" prompt, or null when the project is hidden from Claude or gone. */
export async function draftBulletsPromptAction(projectId: string) {
  await requireSession();
  return svc.projectBulletsPrompt(getDb(), idInput.parse(projectId));
}

/** Read-only: returns the Markdown for the user to copy. */
export async function exportProjectAction(id: string, includeCode: boolean) {
  await requireSession();
  const d = svc.getProject(getDb(), idInput.parse(id));
  if (!d) throw new Error("Project not found");
  return projectMarkdown(d, { includeCode: z.boolean().parse(includeCode) });
}
