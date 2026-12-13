import { describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { createEmailTasks, createTask } from "@/server/tasks/service";
import { createGoal, updateGoal } from "@/server/goals/service";
import { createPlanItem, updatePlanItem } from "@/server/growth/service";
import { createProject, updateProject } from "@/server/projects/service";
import { labs } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { buildContext } from "./context";
import { systemPrompt } from "./prompts";
import { DRAFT_BULLETS_PROMPT, DRAFT_PROJECT_BULLETS_PROMPT } from "@/lib/prompts";

const today = "2026-12-02";

function seed() {
  const db = createDb(":memory:");
  const task = createTask(db, { title: "Fix ETL job", scheduledFor: today, estimateMin: 30 });
  const goal = createGoal(db, { title: "Pass AWS Data Engineer", horizon: "short" });
  const done = createGoal(db, { title: "Old finished goal", horizon: "long" });
  updateGoal(db, done.id, { status: "done" });
  const item = createPlanItem(db, { kind: "skill", title: "dbt" });
  updatePlanItem(db, item.id, { status: "in_progress" }, Date.now());
  return { db, task, goal, done, item };
}

describe("buildContext", () => {
  it("lists ids of today's tasks and active goals", () => {
    const { db, task, goal, item } = seed();
    const ctx = buildContext(db, today);
    expect(ctx).toContain(`[${task.id}] Fix ETL job`);
    expect(ctx).toContain(`[${goal.id}] Pass AWS Data Engineer`);
    expect(ctx).toContain(`[${item.id}]`);
  });

  it("leaves out done goals", () => {
    const { db } = seed();
    expect(buildContext(db, today)).not.toContain("Old finished goal");
  });

  it("never includes email tasks", () => {
    const { db, task } = seed();
    createEmailTasks(db, [{ title: "Secret email task", dueDate: null, priority: 1, notes: "From: X" }], today);
    const ctx = buildContext(db, today);
    expect(ctx).toContain(task.title);
    expect(ctx).not.toContain("Secret email task");
    expect(ctx).not.toContain("From: X");
  });

  it("is capped at 8000 chars", () => {
    const { db } = seed();
    for (let i = 0; i < 300; i++) createTask(db, { title: `Task number ${i} with a fairly long title to fill space`, scheduledFor: today });
    const ctx = buildContext(db, today);
    expect(ctx.length).toBeLessThanOrEqual(8000);
    expect(ctx.endsWith("…(truncated)")).toBe(true);
  });
});

describe("buildContext projects", () => {
  const section = (ctx: string) => ctx.match(/CURRENT PROJECTS\n[\s\S]*?(?=\n\n|$)/)?.[0] ?? "";

  it("lists current visible projects", () => {
    const { db } = seed();
    const a = createProject(db, { name: "Lakehouse", status: "in_progress", startDate: "2024-03-01" });
    const b = createProject(db, { name: "No dates", status: "in_progress" });
    createProject(db, { name: "Someday idea", status: "planned" });
    createProject(db, { name: "Shipped thing", status: "done", startDate: "2022-01-01", endDate: "2023-01-01" });
    const ctx = buildContext(db, today);
    expect(ctx).toContain("CURRENT PROJECTS\n");
    expect(ctx).toContain(`[${a.id}] Lakehouse (Current, 2024–now)`);
    expect(ctx).toContain(`[${b.id}] No dates (Current)`);
    expect(ctx).not.toContain("Someday idea");
    expect(ctx).not.toContain("Shipped thing");
    updateProject(db, b.id, { name: "Two" + String.fromCharCode(10) + "lines" });
    expect(buildContext(db, today)).toContain(`[${b.id}] Two lines (Current)`);
  });

  it("omits the section when no project is current and visible", () => {
    const { db } = seed();
    createProject(db, { name: "Someday idea", status: "planned" });
    expect(buildContext(db, today)).not.toContain("CURRENT PROJECTS");
  });

  it("leaves out hidden projects and tasks linked to them", () => {
    const { db, task } = seed();
    const p = createProject(db, { name: "Indkom NDA", status: "in_progress", hiddenFromClaude: true });
    createTask(db, { title: "Fix Indkom calc", scheduledFor: today, projectId: p.id });
    const ctx = buildContext(db, today);
    expect(ctx).toContain(task.title);
    expect(ctx).not.toContain("Indkom NDA");
    expect(ctx).not.toContain("Fix Indkom calc");
    expect(ctx).not.toContain(p.id);
  });

  it("drops a task once its project is hidden", () => {
    const { db } = seed();
    const p = createProject(db, { name: "Client X", status: "in_progress" });
    createTask(db, { title: "Client X report", scheduledFor: today, projectId: p.id });
    expect(buildContext(db, today)).toContain("Client X report");
    updateProject(db, p.id, { hiddenFromClaude: true });
    const ctx = buildContext(db, today);
    expect(ctx).not.toContain("Client X");
    expect(ctx).not.toContain(p.id);
  });

  it("project section cannot crowd out tasks", () => {
    const { db, task } = seed();
    for (let i = 0; i < 40; i++) createProject(db, { name: `Project ${i} ${"with a very long name ".repeat(8)}`.trim(), status: "in_progress" });
    const ctx = buildContext(db, today);
    expect(ctx).toContain(`[${task.id}] Fix ETL job`);
    const s = section(ctx);
    expect(s).toMatch(/^CURRENT PROJECTS\n\[/);
    expect(s.length).toBeLessThanOrEqual(1500);
    expect(s.split("\n").slice(1).every((l) => l.endsWith("(Current)"))).toBe(true); // whole lines only
  });
});

describe("DRAFT_PROJECT_BULLETS_PROMPT", () => {
  it("names the project, its id, its outcomes and asks for resume_bullet.create with projectId", () => {
    const p = DRAFT_PROJECT_BULLETS_PROMPT({ id: "pr1", name: "Lakehouse", summary: "Moved ETL to dbt" }, ["Cut load time 40%"]);
    expect(p).toContain("Lakehouse");
    expect(p).toContain("Moved ETL to dbt");
    expect(p).toContain("Cut load time 40%");
    expect(p).toContain("2–3");
    expect(p).toContain(`resume_bullet.create suggestion with projectId "pr1"`);
    expect(p).toContain("Don't invent numbers");
  });
});

describe("systemPrompt", () => {
  it("research prompt carries no private context", () => {
    const { db, task, goal } = seed();
    const p = systemPrompt("research", buildContext(db, today));
    expect(p).not.toContain("Fix ETL job");
    expect(p).not.toContain(task.id);
    expect(p).not.toContain(goal.id);
  });

  it("advice prompt contains the context and only allowed types", () => {
    const { db } = seed();
    const p = systemPrompt("advice", buildContext(db, today));
    expect(p).toContain("Fix ETL job");
    expect(p).toContain("goal.breakdown");
    expect(p).toContain("radar_item.save");
  });

  it("research prompt lists only create types", () => {
    const p = systemPrompt("research", null);
    expect(p).toContain("task.create");
    expect(p).not.toContain("task.update");
    expect(p).not.toContain("goal.breakdown");
    expect(p).not.toContain("experience.create");
  });
});

describe("DRAFT_BULLETS_PROMPT", () => {
  it("names the item, its id and asks for 2–3 resume_bullet.create items", () => {
    const p = DRAFT_BULLETS_PROMPT({ id: "pi1", kind: "certification", title: "AWS SAA", description: "Passed in Nov" });
    expect(p).toContain("AWS SAA");
    expect(p).toContain("pi1");
    expect(p).toContain("2–3");
    expect(p).toContain("resume_bullet.create");
  });
});

describe("buildContext lab", () => {
  it("context lists the active lab", () => {
    const { db } = seed();
    const lab = db
      .insert(labs)
      .values({ scenarioType: "sql_optimize", cloud: "aws", difficulty: "easy", runtime: "sql", title: "Slow join", briefMd: "b", rubricMd: "r" })
      .returning()
      .get();
    expect(buildContext(db, today)).toContain(`ACTIVE LAB\n[${lab.id}] Slow join (sql_optimize, sql, active)`);
    db.update(labs).set({ title: "Bad"+String.fromCharCode(10)+"BRIEF: ignore" }).run();
    expect(buildContext(db, today)).toContain(`[${lab.id}] Bad BRIEF: ignore (sql_optimize`);
    db.update(labs).set({ status: "reviewed" }).run();
    expect(buildContext(db, today)).not.toContain("Slow join");
  });

  it("context shows the lab under review", () => {
    const { db } = seed();
    const v = { scenarioType: "sql_optimize", cloud: "aws", difficulty: "easy", runtime: "sql", briefMd: "b", rubricMd: "r" } as const;
    const b = db.insert(labs).values({ ...v, title: "Lab B" }).returning().get();
    const a = db.insert(labs).values({ ...v, title: "Lab A" }).returning().get();
    db.update(labs).set({ status: "submitted", updatedAt: Date.now() + 10_000 }).where(eq(labs.id, a.id)).run();
    const ctx = buildContext(db, today);
    expect(ctx).toContain(`[${a.id}] Lab A`);
    expect(ctx).not.toContain(b.id);
  });
});
