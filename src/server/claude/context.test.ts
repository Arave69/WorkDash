import { describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { addLog } from "@/server/tasks/log";
import { createNote } from "@/server/day/notes";
import { createEmailTasks, createTask, setDuration, setTaskStatus } from "@/server/tasks/service";
import { addStep } from "@/server/tasks/steps";
import { createGoal, updateGoal } from "@/server/goals/service";
import { createPlanItem, updatePlanItem } from "@/server/growth/service";
import { addEntry, createProject, setProjectTags, updateProject } from "@/server/projects/service";
import { dayLogs, labs, projects } from "@/server/db/schema";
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

  it("gets nothing new from multi-day tasks, finished tasks, steps or logged time", () => {
    const { db, task } = seed();
    const before = buildContext(db, today);
    const week = createTask(db, { title: "Week-long task", scheduledFor: "2026-12-01" });
    setDuration(db, week.id, 5, false, today);
    setTaskStatus(db, createTask(db, { title: "Finished backlog task" }).id, "done", Date.parse(`${today}T09:00:00+08:00`));
    addStep(db, task.id, "Check the source");
    addLog(db, task.id, { day: today, minutes: 20 });
    const [email] = createEmailTasks(db, [{ title: "Secret email task", dueDate: null, priority: 1, notes: null }], today);
    setDuration(db, email.id, 5, false, today);
    addStep(db, email.id, "Secret step");
    expect(buildContext(db, today)).toBe(before);
  });

  it("gets nothing new from notes, planned and wrapped days, or the personal mark", () => {
    const { db } = seed();
    const shown = createProject(db, { name: "Lakehouse", status: "in_progress" });
    const hidden = createProject(db, { name: "Secret client", status: "in_progress", hiddenFromClaude: true });
    const before = buildContext(db, today);
    expect(before).toContain("Lakehouse");
    for (const projectId of [shown.id, hidden.id, null]) {
      for (const kind of ["learning", "result"] as const) createNote(db, { day: today, kind, text: "Secret note", url: "https://note.test/", projectId, taskId: null });
    }
    db.insert(dayLogs).values([{ day: "2026-12-01", plannedAt: 1, wrappedAt: 2 }, { day: today, plannedAt: 3 }]).run();
    for (const p of [shown, hidden]) updateProject(db, p.id, { isPersonal: true });
    expect(buildContext(db, today)).toBe(before);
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
  const section = (ctx: string) => ctx.match(/PROJECTS\n[\s\S]*?(?=\n\n|$)/)?.[0] ?? "";
  const touch = (db: ReturnType<typeof createDb>, id: string, updatedAt: number) => db.update(projects).set({ updatedAt }).where(eq(projects.id, id)).run();

  it("lists every visible project of any status", () => {
    const { db } = seed();
    const a = createProject(db, { name: "Lakehouse", status: "in_progress", startDate: "2024-03-01" });
    const b = createProject(db, { name: "No dates", status: "in_progress" });
    const c = createProject(db, { name: "Someday idea", status: "planned" });
    const d = createProject(db, { name: "Shipped thing", status: "done", startDate: "2022-01-01", endDate: "2023-01-01" });
    const ctx = buildContext(db, today);
    expect(ctx).toContain("PROJECTS\n");
    expect(ctx).not.toContain("CURRENT PROJECTS");
    expect(ctx).toContain(`[${a.id}] Lakehouse (Current, 2024–now)`);
    expect(ctx).toContain(`[${b.id}] No dates (Current)`);
    expect(ctx).toContain(`[${c.id}] Someday idea (Planned)`);
    expect(ctx).toContain(`[${d.id}] Shipped thing (Done, 2022–2023)`);
  });

  it("omits the section when there are no visible projects", () => {
    const { db } = seed();
    createProject(db, { name: "Secret", status: "done", hiddenFromClaude: true });
    expect(buildContext(db, today)).not.toMatch(/^PROJECTS$/m);
  });

  it("line carries tags and the first 3 problems, each cut to 80 chars", () => {
    const { db } = seed();
    const p = createProject(db, { name: "Lakehouse", status: "in_progress" });
    setProjectTags(db, p.id, ["dbt", "aws"]);
    const long = "x".repeat(100);
    for (const t of ["first problem", long, "third problem", "fourth problem"]) addEntry(db, p.id, { kind: "problem", text: t });
    addEntry(db, p.id, { kind: "learning", text: "a learning" });
    const line = section(buildContext(db, today)).split("\n")[1];
    expect(line).toBe(`[${p.id}] Lakehouse (Current): aws, dbt; problems: first problem; ${"x".repeat(79)}…; third problem`);
    expect(line).not.toContain("fourth problem");
    expect(line).not.toContain("a learning");
  });

  it("drops the tag and problem parts when empty", () => {
    const { db } = seed();
    const p = createProject(db, { name: "Tagged", status: "in_progress" });
    setProjectTags(db, p.id, ["dbt"]);
    const q = createProject(db, { name: "Troubled", status: "in_progress" });
    addEntry(db, q.id, { kind: "problem", text: "it broke" });
    const ctx = buildContext(db, today);
    expect(ctx).toContain(`[${p.id}] Tagged (Current): dbt\n`);
    expect(ctx).toContain(`[${q.id}] Troubled (Current); problems: it broke`);
  });

  it("keeps newlines and separators in a problem on one line", () => {
    const { db } = seed();
    const p = createProject(db, { name: "Multi", status: "in_progress" });
    addEntry(db, p.id, { kind: "problem", text: "line one\nline two\u2028line three" });
    const lines = section(buildContext(db, today)).split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("problems: line one line two line three");
  });

  it("lists newest updatedAt first", () => {
    const { db } = seed();
    const a = createProject(db, { name: "Older", status: "done" });
    const b = createProject(db, { name: "Newer", status: "planned" });
    touch(db, a.id, 1000);
    touch(db, b.id, 2000);
    const lines = section(buildContext(db, today)).split("\n");
    expect(lines[1]).toContain("Newer");
    expect(lines[2]).toContain("Older");
  });

  it("never leaks a hidden project, its tags, problems or tasks", () => {
    const { db, task } = seed();
    const p = createProject(db, { name: "Indkom NDA", status: "in_progress", hiddenFromClaude: true });
    setProjectTags(db, p.id, ["clienttag"]);
    addEntry(db, p.id, { kind: "problem", text: "secretproblem" });
    createTask(db, { title: "Fix Indkom calc", scheduledFor: today, projectId: p.id });
    const ctx = buildContext(db, today);
    expect(ctx).toContain(task.title);
    for (const s of ["Indkom NDA", "clienttag", "secretproblem", "Fix Indkom calc", p.id]) expect(ctx).not.toContain(s);
  });

  it("drops a project once it is hidden", () => {
    const { db } = seed();
    const p = createProject(db, { name: "Client X", status: "in_progress" });
    addEntry(db, p.id, { kind: "problem", text: "client x problem" });
    createTask(db, { title: "Client X report", scheduledFor: today, projectId: p.id });
    expect(buildContext(db, today)).toContain("client x problem");
    updateProject(db, p.id, { hiddenFromClaude: true });
    const ctx = buildContext(db, today);
    expect(ctx).not.toContain("Client X");
    expect(ctx).not.toContain("client x problem");
    expect(ctx).not.toContain(p.id);
  });

  it("flattens control characters in the name", () => {
    const { db } = seed();
    const b = createProject(db, { name: "No dates", status: "in_progress" });
    updateProject(db, b.id, { name: "Two" + String.fromCharCode(10) + "lines" });
    expect(buildContext(db, today)).toContain(`[${b.id}] Two lines (Current)`);
  });

  it("one oversized line does not drop the older projects", () => {
    const { db } = seed();
    const old = createProject(db, { name: "Older small", status: "done" });
    const big = createProject(db, { name: "Newest huge", status: "in_progress" });
    setProjectTags(db, big.id, Array.from({ length: 30 }, (_, i) => `tag${String(i).padStart(2, "0")}${"z".repeat(60)}`));
    touch(db, old.id, 1000);
    touch(db, big.id, 2000);
    const s = section(buildContext(db, today));
    expect(s).toContain("Newest huge");
    expect(s).toContain(`[${old.id}] Older small (Done)`);
    expect(s).not.toContain("tag08");
    expect(s.length).toBeLessThanOrEqual(1500);
  });

  it("project section cannot crowd out tasks and cuts at whole lines", () => {
    const { db, task } = seed();
    for (let i = 0; i < 40; i++) createProject(db, { name: `Project ${i} ${"with a very long name ".repeat(8)}`.trim(), status: "in_progress" });
    const ctx = buildContext(db, today);
    expect(ctx).toContain(`[${task.id}] Fix ETL job`);
    const s = section(ctx);
    expect(s).toMatch(/^PROJECTS\n\[/);
    expect(s.length).toBeLessThanOrEqual(1500);
    expect(s.split("\n").slice(1).every((l) => l.endsWith("(Current)"))).toBe(true);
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
