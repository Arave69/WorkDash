import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { chatMessages, chatThreads, experiences, goals, planItems, resumeBullets, suggestions, tasks } from "@/server/db/schema";
import { createGoal, deleteGoal } from "@/server/goals/service";
import { createTask, listTasks } from "@/server/tasks/service";
import { listBullets } from "@/server/resume/service";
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
  [tasks, goals, planItems, resumeBullets, experiences].map((t) => db.select().from(t).all().length);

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
    expect(counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it("returns null for unknown ids", () => {
    const s = add({ type: "experience.create", payload: { company: "C", role: "R", startDate: "2020-01-01", bullets: ["b"] } });
    db.delete(chatMessages).run(); // cascades the suggestion away
    expect(acceptSuggestion(db, s.id, 1)).toBeNull();
    expect(dismissSuggestion(db, "nope", 1)).toBeNull();
    expect(counts()).toEqual([0, 0, 0, 0, 0]);
  });
});
