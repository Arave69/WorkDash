import { describe, expect, it } from "vitest";
import { describeSuggestion, type Lookup } from "./describe";

const lookup: Lookup = {
  tasks: new Map([
    ["t1", { title: "Fix ETL job", priority: 2, status: "todo", scheduledFor: "2026-12-02", estimateMin: 30, projectId: null }],
    ["t2", { title: "Fix Indkom calc", priority: 2, status: "todo", scheduledFor: null, estimateMin: null, projectId: "pHidden" }],
    ["t3", { title: "Write dbt tests", priority: 2, status: "todo", scheduledFor: null, estimateMin: null, projectId: "pVis" }],
  ]),
  goals: new Map([["g1", "Pass AWS Data Engineer"]]),
  planItems: new Map([["p1", { title: "dbt", status: "planned", targetDate: null }]]),
  experiences: new Map([["e1", "Data Engineer at Acme"]]),
  projects: new Map([
    ["pVis", "Lakehouse"],
    ["pHidden", null],
  ]),
};

describe("describeSuggestion", () => {
  it("task.update shows before and after priority", () => {
    const d = describeSuggestion({ type: "task.update", payload: { id: "t1", priority: 1 } }, lookup);
    expect(d.title).toBe('Update task "Fix ETL job"');
    expect(d.lines).toContain("Priority: P2 → P1");
  });

  it("goal.breakdown lists each task under the goal title", () => {
    const d = describeSuggestion(
      { type: "goal.breakdown", payload: { goalId: "g1", tasks: [{ title: "Read docs", estimateMin: 45 }, { title: "Mock exam" }] } },
      lookup,
    );
    expect(d.title).toBe('Add 2 tasks to goal "Pass AWS Data Engineer"');
    expect(d.lines).toEqual(["Read docs · 45m", "Mock exam"]);
  });

  it("unknown id shows deleted item", () => {
    const d = describeSuggestion({ type: "task.update", payload: { id: "gone", status: "done" } }, lookup);
    expect(d.title).toBe('Update task "(deleted item)"');
  });

  it("experience.create lists role and bullets", () => {
    const d = describeSuggestion(
      { type: "experience.create", payload: { company: "Acme", role: "Data Engineer", startDate: "2021-03", bullets: ["Built OEE dashboards"] } },
      lookup,
    );
    expect(d.title).toBe("Add role: Data Engineer at Acme");
    expect(d.lines).toContain("2021-03 – present");
    expect(d.lines).toContain("• Built OEE dashboards");
  });

  it("radar_item.save card names the item and the task it adds", () => {
    const d = describeSuggestion(
      { type: "radar_item.save", payload: { title: "MCP spec update", url: "https://x.com/mcp", category: "mcp" } },
      lookup,
    );
    expect(d.title).toBe("Save to radar: MCP spec update");
    expect(d.lines).toContain("https://x.com/mcp");
    expect(d.lines).toContain('Also adds task "Learn: MCP spec update"');
  });
});

describe("describeSuggestion projects", () => {
  const text = (d: { title: string; lines: string[] }) => [d.title, ...d.lines].join("\n");

  it("shows the name of a visible project", () => {
    const t = describeSuggestion({ type: "task.create", payload: { title: "Add tests", projectId: "pVis" } }, lookup);
    expect(t.lines).toContain("Project: Lakehouse");
    const b = describeSuggestion({ type: "resume_bullet.create", payload: { text: "Cut load 40%", projectId: "pVis" } }, lookup);
    expect(b.lines).toContain("Project: Lakehouse");
    expect(describeSuggestion({ type: "task.update", payload: { id: "t3", priority: 1 } }, lookup).title).toBe('Update task "Write dbt tests"');
  });

  it("never shows a hidden project's name", () => {
    const t = describeSuggestion({ type: "task.create", payload: { title: "Add tests", projectId: "pHidden" } }, lookup);
    expect(t.lines).toContain("Project: hidden from Claude");
    const b = describeSuggestion({ type: "resume_bullet.create", payload: { text: "Cut load 40%", projectId: "pHidden" } }, lookup);
    expect(b.lines).toContain("Project: hidden from Claude");
    expect(text(t) + text(b)).not.toContain("pHidden");
  });

  it("marks a project that no longer exists as removed", () => {
    const t = describeSuggestion({ type: "task.create", payload: { title: "Add tests", projectId: "gone" } }, lookup);
    expect(t.lines).toContain("Project: removed");
  });

  it("task.update on a hidden-project task hides the task title", () => {
    const d = describeSuggestion({ type: "task.update", payload: { id: "t2", status: "done" } }, lookup);
    expect(d.title).toBe("Update a task in a hidden project");
    expect(text(d)).not.toContain("Fix Indkom calc");
  });
});

describe("describeSuggestion project_entry.create", () => {
  const text = (d: { title: string; lines: string[] }) => [d.title, ...d.lines].join("\n");
  const card = (projectId: string, kind: "outcome" | "problem" | "learning" = "outcome") =>
    ({ type: "project_entry.create", payload: { projectId, kind, text: "Secret NDA detail", solution: "Secret fix" } }) as const;

  it("visible project shows the kind, name, text and project line", () => {
    expect(describeSuggestion(card("pVis"), lookup)).toEqual({
      title: 'Add an outcome to "Lakehouse"',
      lines: ["Secret NDA detail", "Project: Lakehouse"],
    });
    const p = describeSuggestion(card("pVis", "problem"), lookup);
    expect(p.title).toBe('Add a problem to "Lakehouse"');
    expect(p.lines).toContain("Fix: Secret fix");
    expect(describeSuggestion(card("pVis", "learning"), lookup).title).toBe('Add a learning to "Lakehouse"');
  });

  it("hidden project shows no text", () => {
    const d = describeSuggestion(card("pHidden", "problem"), lookup);
    expect(d.title).toBe("Add an entry to a hidden project");
    expect(d.lines).toEqual(["Project: hidden from Claude"]);
    expect(text(d)).not.toContain("Secret");
  });

  it("removed project", () => {
    const d = describeSuggestion(card("gone"), lookup);
    expect(d.title).toBe("Add an entry to a removed project");
    expect(text(d)).not.toContain("Secret");
  });
});
