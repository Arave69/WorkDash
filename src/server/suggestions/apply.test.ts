import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { chatMessages, chatThreads, experiences, goals, labs, planItems, radarItems, resumeBullets, suggestions, tasks, workLog } from "@/server/db/schema";
import { createGoal, deleteGoal } from "@/server/goals/service";
import { createTask, listTasks, setDuration, startTimer, stopTimer } from "@/server/tasks/service";
import { listBullets } from "@/server/resume/service";
import { createProject, getProject, updateProject } from "@/server/projects/service";
import { acceptSuggestion, dismissSuggestion } from "./apply";

let db: Db;
let messageId: string;
beforeEach(() => {
  db = createDb(":memory:");
  const t = db.insert(chatThreads).values({ title: "t" }).returning().get();
  messageId = db.insert(chatMessages).values({ threadId: t.id, role: "assistant", mode: "advice", content: "x" }).returning().get().id;
});

const add = (payload: unknown) =>
  db.insert(suggestions).values({ messageId, type: (payload as { type: string }).type, payload }).returning().get();
const row = (id: string) => db.select().from(suggestions).where(eq(suggestions.id, id)).get()!;
const counts = () =>
  [tasks, goals, planItems, resumeBullets, experiences, radarItems].map((t) => db.select().from(t).all().length);

describe("suggestion applier", () => {
  it("goal.breakdown creates exactly those tasks", () => {
    const g = createGoal(db, { title: "G", horizon: "short" });
    const titles = ["a", "b", "c"];
    const s = add({ type: "goal.breakdown", payload: { goalId: g.id, tasks: titles.map((title) => ({ title })) } });
    expect(acceptSuggestion(db, s.id, 5)).toEqual({ status: "accepted" });
    const made = listTasks(db, { goalId: g.id });
    expect(made.map((t) => t.title).sort()).toEqual(titles);
    expect(made.every((t) => t.source === "ai")).toBe(true);
    expect(row(s.id)).toMatchObject({ status: "accepted", resolvedAt: 5 });
  });

  it("dismiss writes nothing", () => {
    const s = add({ type: "task.create", payload: { title: "x" } });
    const before = counts();
    expect(dismissSuggestion(db, s.id, 5)).toEqual({ status: "dismissed" });
    expect(counts()).toEqual(before);
    expect(row(s.id).status).toBe("dismissed");
    expect(acceptSuggestion(db, s.id, 6)).toEqual({ status: "unchanged", current: "dismissed" });
  });

  it("accepting twice applies once", () => {
    const s = add({ type: "task.create", payload: { title: "x" } });
    acceptSuggestion(db, s.id, 1);
    expect(acceptSuggestion(db, s.id, 2)).toEqual({ status: "unchanged", current: "accepted" });
    expect(db.select().from(tasks).all()).toHaveLength(1);
  });

  it("missing target marks failed and writes nothing", () => {
    const g = createGoal(db, { title: "G", horizon: "short" });
    deleteGoal(db, g.id);
    const s = add({ type: "goal.breakdown", payload: { goalId: g.id, tasks: [{ title: "a" }] } });
    const r = acceptSuggestion(db, s.id, 1);
    expect(r).toMatchObject({ status: "failed" });
    expect((r as { error: string }).error).toMatch(/goal/i);
    expect(db.select().from(tasks).all()).toHaveLength(0);
    expect(row(s.id)).toMatchObject({ status: "failed", resolvedAt: 1 });
  });

  it("task.update status done sets completedAt", () => {
    const t = createTask(db, { title: "x" });
    const s = add({ type: "task.update", payload: { id: t.id, status: "done", priority: 1 } });
    acceptSuggestion(db, s.id, 77);
    const u = db.select().from(tasks).where(eq(tasks.id, t.id)).get()!;
    expect(u).toMatchObject({ status: "done", completedAt: 77, priority: 1 });
  });

  it("task.update to done on a long timer is blocked and rolls back the whole card", () => {
    const HOUR = 60 * 60_000;
    const t = createTask(db, { title: "x" });
    const before = startTimer(db, t.id, 0);
    const s = add({ type: "task.update", payload: { id: t.id, estimateMin: 45, scheduledFor: "2026-12-11", status: "done" } });
    expect(acceptSuggestion(db, s.id, 4 * HOUR)).toEqual({ status: "blocked", error: "Stop this task's timer first, then accept." });
    expect(row(s.id)).toEqual(s);
    expect(listTasks(db)).toEqual([before]);
    expect(db.select().from(workLog).all()).toEqual([]);
    stopTimer(db, t.id, 4 * HOUR, { startedAt: 0, at: null });
    expect(acceptSuggestion(db, s.id, 4 * HOUR)).toEqual({ status: "accepted" });
    expect(listTasks(db)[0]).toMatchObject({ estimateMin: 45, scheduledFor: "2026-12-11", status: "done" });
  });

  it("task.update with a new day moves a multi-day task and keeps its length", () => {
    const t = createTask(db, { title: "x", scheduledFor: "2026-12-07" });
    setDuration(db, t.id, 5, false, "2026-12-07");
    const s = add({ type: "task.update", payload: { id: t.id, scheduledFor: "2026-12-11" } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    expect(db.select().from(tasks).get()).toMatchObject({ scheduledFor: "2026-12-11", endDate: "2026-12-17", movedCount: 1 });
  });

  it("experience.create adds role and its bullets in one go", () => {
    const s = add({ type: "experience.create", payload: { company: "C", role: "R", startDate: "2020-01-01", bullets: ["b1", "b2"] } });
    expect(acceptSuggestion(db, s.id, 1)!.status).toBe("accepted");
    const e = db.select().from(experiences).get()!;
    const bs = listBullets(db, e.id);
    expect(bs).toHaveLength(2);
    expect(bs.every((b) => b.status === "draft")).toBe(true);
  });

  it("stored payload is re-validated", () => {
    const s = add({ type: "task.create", payload: { title: "" } });
    expect(acceptSuggestion(db, s.id, 1)!.status).toBe("failed");
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("a pending plan_item.create of kind project is refused", () => {
    const s = add({ type: "plan_item.create", payload: { kind: "project", title: "Old card" } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "failed", error: "Stored suggestion is no longer valid" });
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("returns null for unknown ids", () => {
    const s = add({ type: "experience.create", payload: { company: "C", role: "R", startDate: "2020-01-01", bullets: ["b"] } });
    db.delete(chatMessages).run(); // cascades the suggestion away
    expect(acceptSuggestion(db, s.id, 1)).toBeNull();
    expect(dismissSuggestion(db, "nope", 1)).toBeNull();
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("radar_item.save creates a saved item and a radar task", () => {
    const s = add({ type: "radar_item.save", payload: { title: "Claude 5", url: "https://anthropic.com/news/claude-5", summary: "New model.", category: "claude_model" } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    const items = db.select().from(radarItems).all();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Claude 5", url: "https://anthropic.com/news/claude-5", status: "saved", category: "claude_model" });
    const ts = db.select().from(tasks).all();
    expect(ts).toHaveLength(1);
    expect(ts[0]).toMatchObject({ source: "radar", title: "Learn: Claude 5", notes: "https://anthropic.com/news/claude-5\n\nNew model.", scheduledFor: null });
    expect(ts[0].title.startsWith("Learn: ")).toBe(true);
    expect(ts[0].notes).toContain("https://anthropic.com/news/claude-5");
  });

  it("radar_item.save on a known url marks it saved without duplicating", () => {
    db.insert(radarItems).values({ title: "Old", url: "https://x.com/a", category: "mcp", status: "new" }).run();
    const s = add({ type: "radar_item.save", payload: { title: "Same", url: "https://X.com/a/?utm_source=feed#top" } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    const items = db.select().from(radarItems).all();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ url: "https://x.com/a", status: "saved", title: "Old" });
    expect(db.select().from(tasks).all()).toHaveLength(1);
  });

  it("radar_item.save stores the normalized url", () => {
    const s = add({ type: "radar_item.save", payload: { title: "T", url: "https://Example.com/p/?gclid=1&q=2#x" } });
    acceptSuggestion(db, s.id, 1);
    expect(db.select().from(radarItems).get()!.url).toBe("https://example.com/p?q=2");
    expect(db.select().from(tasks).get()!.notes).toBe("https://example.com/p?q=2");
  });

  it("resume_bullet.create with a missing labId fails and writes nothing", () => {
    const s = add({ type: "resume_bullet.create", payload: { text: "Cut query time 80%", labId: "no-such-lab" } });
    const r = acceptSuggestion(db, s.id, 1);
    expect(r).toMatchObject({ status: "failed" });
    expect((r as { error: string }).error).toMatch(/lab/i);
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("resume_bullet.create links an existing lab", () => {
    const lab = db
      .insert(labs)
      .values({ scenarioType: "sql_optimize", cloud: "none", difficulty: "easy", runtime: "sql", title: "L", briefMd: "b", rubricMd: "r" })
      .returning()
      .get();
    const s = add({ type: "resume_bullet.create", payload: { text: "Cut query time 80%", labId: lab.id } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    expect(db.select().from(resumeBullets).get()!.labId).toBe(lab.id);
  });

  it("task.create with projectId links the task", () => {
    const p = createProject(db, { name: "Lakehouse" });
    const s = add({ type: "task.create", payload: { title: "Write dbt tests", projectId: p.id } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    expect(db.select().from(tasks).get()).toMatchObject({ title: "Write dbt tests", projectId: p.id, source: "ai" });
  });

  it("resume_bullet.create with projectId links the bullet", () => {
    const p = createProject(db, { name: "Lakehouse" });
    const s = add({ type: "resume_bullet.create", payload: { text: "Cut load time 40%", projectId: p.id } });
    expect(acceptSuggestion(db, s.id, 1)).toEqual({ status: "accepted" });
    expect(db.select().from(resumeBullets).get()!.projectId).toBe(p.id);
  });

  it("a missing projectId fails and writes nothing", () => {
    const s = add({ type: "task.create", payload: { title: "x", projectId: "no-such-project" } });
    const r = acceptSuggestion(db, s.id, 1);
    expect(r).toMatchObject({ status: "failed" });
    expect((r as { error: string }).error).toMatch(/project not found/i);
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("resume_bullet.create to a hidden project is refused", () => {
    const p = createProject(db, { name: "Indkom NDA", hiddenFromClaude: true });
    const s = add({ type: "resume_bullet.create", payload: { text: "Cut calc time 50%", projectId: p.id } });
    const r = acceptSuggestion(db, s.id, 1);
    expect(r).toMatchObject({ status: "failed" });
    expect((r as { error: string }).error).toMatch(/hidden from Claude/);
    expect(db.select().from(resumeBullets).all()).toHaveLength(0);
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("task.create to a hidden project is refused", () => {
    const p = createProject(db, { name: "Indkom NDA", hiddenFromClaude: true });
    const s = add({ type: "task.create", payload: { title: "Fix Indkom calc", projectId: p.id } });
    const r = acceptSuggestion(db, s.id, 1);
    expect((r as { error: string }).error).toMatch(/hidden from Claude/);
    expect(counts()).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("task.update on a task linked to a hidden project is refused", () => {
    const p = createProject(db, { name: "Indkom NDA", hiddenFromClaude: true });
    const t = createTask(db, { title: "Fix Indkom calc", projectId: p.id });
    const s = add({ type: "task.update", payload: { id: t.id, status: "done", priority: 1 } });
    const r = acceptSuggestion(db, s.id, 1);
    expect((r as { error: string }).error).toMatch(/hidden from Claude/);
    expect(db.select().from(tasks).where(eq(tasks.id, t.id)).get()).toEqual(t);
  });

  describe("project_entry.create", () => {
    const card = (projectId: string, extra: object = {}) => add({ type: "project_entry.create", payload: { projectId, kind: "outcome", text: "Cut load time 40%", ...extra } });
    const entries = (id: string) => getProject(db, id)!.entries;

    it("adds the entry to a visible project", () => {
      const p = createProject(db, { name: "Lakehouse" });
      expect(acceptSuggestion(db, card(p.id).id, 1)).toEqual({ status: "accepted" });
      expect(entries(p.id)).toMatchObject([{ kind: "outcome", text: "Cut load time 40%", solution: null }]);
    });

    it("keeps solution for a problem only", () => {
      const p = createProject(db, { name: "Lakehouse" });
      acceptSuggestion(db, card(p.id, { kind: "problem", solution: "Add index" }).id, 1);
      acceptSuggestion(db, card(p.id, { kind: "learning", solution: "ignored" }).id, 1);
      expect(entries(p.id).map((e) => [e.kind, e.solution]).sort()).toEqual([["learning", null], ["problem", "Add index"]]);
    });

    it("refuses a hidden project, including one hidden after the card was made", () => {
      const hidden = createProject(db, { name: "Indkom NDA", hiddenFromClaude: true });
      const r = acceptSuggestion(db, card(hidden.id).id, 1);
      expect((r as { error: string }).error).toMatch(/hidden from Claude/);
      const p = createProject(db, { name: "Later hidden" });
      const s = card(p.id);
      updateProject(db, p.id, { hiddenFromClaude: true });
      expect((acceptSuggestion(db, s.id, 1) as { error: string }).error).toMatch(/hidden from Claude/);
      expect(entries(hidden.id)).toHaveLength(0);
      expect(entries(p.id)).toHaveLength(0);
    });

    it("refuses a missing project", () => {
      const r = acceptSuggestion(db, card("no-such-project").id, 1);
      expect((r as { error: string }).error).toMatch(/project not found/i);
    });
  });
});
