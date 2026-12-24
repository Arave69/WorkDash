import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { experiences, goals, labs, planItems, projects, radarItems, suggestions, tasks, type SuggestionRow } from "@/server/db/schema";
import { suggestionSchema, type Suggestion } from "@/server/claude/protocol";
import { createTask, setTaskStatus, updateTask } from "@/server/tasks/service";
import { TimerQuestion } from "@/server/tasks/log";
import { createGoal } from "@/server/goals/service";
import { createPlanItem, updatePlanItem } from "@/server/growth/service";
import { createBullet, createExperience } from "@/server/resume/service";
import { normalizeUrl } from "@/server/radar/url";
import { radarTaskInput } from "@/server/radar/task";
import { addEntry, isProjectVisible } from "@/server/projects/service";

type Tx = Db; // transaction handle shares the Db query API

const TABLES = { goal: goals, task: tasks, "plan item": planItems, experience: experiences, lab: labs, project: projects } as const;

function need(db: Tx, what: keyof typeof TABLES, id: string | null | undefined): void {
  if (id == null) return;
  const t = TABLES[what];
  if (!db.select({ id: t.id }).from(t).where(eq(t.id, id)).get()) {
    throw new Error(`${what[0].toUpperCase()}${what.slice(1)} not found (it may have been deleted)`);
  }
}

/** A card may not write into, or change records of, a project hidden from Claude. */
function needVisibleProject(db: Tx, id: string | null | undefined): void {
  need(db, "project", id);
  if (id == null) return;
  const p = db.select({ hiddenFromClaude: projects.hiddenFromClaude }).from(projects).where(eq(projects.id, id)).get()!;
  if (!isProjectVisible(p)) throw new Error("Project is hidden from Claude");
}

/** The only code path where a suggestion changes data. Throws on any problem; caller rolls back. */
function apply(db: Tx, s: Suggestion, nowMs: number): void {
  switch (s.type) {
    case "task.create": {
      const p = s.payload;
      need(db, "goal", p.goalId);
      need(db, "plan item", p.planItemId);
      needVisibleProject(db, p.projectId);
      createTask(db, { ...p, source: "ai", priority: p.priority as 1 | 2 | 3 | undefined });
      return;
    }
    case "task.update": {
      const { id, status, ...patch } = s.payload;
      need(db, "task", id);
      needVisibleProject(db, db.select({ projectId: tasks.projectId }).from(tasks).where(eq(tasks.id, id)).get()!.projectId);
      if (Object.keys(patch).length) updateTask(db, id, patch as Parameters<typeof updateTask>[2]);
      if (status) setTaskStatus(db, id, status, nowMs);
      return;
    }
    case "goal.create":
      createGoal(db, s.payload);
      return;
    case "goal.breakdown":
      need(db, "goal", s.payload.goalId);
      for (const t of s.payload.tasks) createTask(db, { ...t, priority: t.priority as 1 | 2 | 3 | undefined, goalId: s.payload.goalId, source: "ai" });
      return;
    case "plan_item.create":
      createPlanItem(db, s.payload);
      return;
    case "plan_item.update": {
      const { id, ...patch } = s.payload;
      need(db, "plan item", id);
      updatePlanItem(db, id, patch, nowMs);
      return;
    }
    case "resume_bullet.create":
      need(db, "experience", s.payload.experienceId);
      need(db, "plan item", s.payload.planItemId);
      needVisibleProject(db, s.payload.projectId);
      need(db, "lab", s.payload.labId);
      createBullet(db, s.payload);
      return;
    case "experience.create": {
      const { bullets = [], ...input } = s.payload;
      const e = createExperience(db, input);
      for (const text of bullets) createBullet(db, { text, experienceId: e.id });
      return;
    }
    case "project_entry.create": {
      const { projectId, kind, text, solution } = s.payload;
      needVisibleProject(db, projectId);
      addEntry(db, projectId, { kind, text, solution: kind === "problem" ? solution : null });
      return;
    }
    case "radar_item.save": {
      const { title, summary, category } = s.payload;
      const url = normalizeUrl(s.payload.url);
      const known = db.select({ id: radarItems.id }).from(radarItems).where(eq(radarItems.url, url)).get();
      if (known) db.update(radarItems).set({ status: "saved" }).where(eq(radarItems.id, known.id)).run();
      else db.insert(radarItems).values({ title, url, summary: summary || null, category, status: "saved" }).run();
      createTask(db, radarTaskInput({ title, url, summary }));
      return;
    }
  }
}

const find = (db: Db, id: string) => db.select().from(suggestions).where(eq(suggestions.id, id)).get();

/** Returns null for an unknown suggestion id. Only a pending row is ever applied. */
export function acceptSuggestion(
  db: Db,
  id: string,
  nowMs: number,
): { status: "accepted" } | { status: "failed" | "blocked"; error: string } | { status: "unchanged"; current: SuggestionRow["status"] } | null {
  const row = find(db, id);
  if (!row) return null;
  if (row.status !== "pending") return { status: "unchanged", current: row.status };
  try {
    db.transaction((tx) => {
      const parsed = suggestionSchema.safeParse(row.payload);
      if (!parsed.success) throw new Error("Stored suggestion is no longer valid");
      apply(tx as unknown as Tx, parsed.data, nowMs);
      tx.update(suggestions).set({ status: "accepted", error: null, resolvedAt: nowMs }).where(eq(suggestions.id, id)).run();
    });
    return { status: "accepted" };
  } catch (e) {
    // Rolled back like a failure, but the card stays pending so it can be accepted later.
    if (e instanceof TimerQuestion) return { status: "blocked", error: "Stop this task's timer first, then accept." };
    const error = e instanceof Error ? e.message : String(e);
    db.update(suggestions).set({ status: "failed", error, resolvedAt: nowMs }).where(eq(suggestions.id, id)).run();
    return { status: "failed", error };
  }
}

/** Returns null for an unknown suggestion id. Writes only the suggestion row. */
export function dismissSuggestion(
  db: Db,
  id: string,
  nowMs: number,
): { status: "dismissed" } | { status: "unchanged"; current: SuggestionRow["status"] } | null {
  const row = find(db, id);
  if (!row) return null;
  if (row.status !== "pending") return { status: "unchanged", current: row.status };
  db.update(suggestions).set({ status: "dismissed", resolvedAt: nowMs }).where(eq(suggestions.id, id)).run();
  return { status: "dismissed" };
}
