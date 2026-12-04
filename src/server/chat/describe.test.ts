import { describe, expect, it } from "vitest";
import { describeSuggestion, type Lookup } from "./describe";

const lookup: Lookup = {
  tasks: new Map([["t1", { title: "Fix ETL job", priority: 2, status: "todo", scheduledFor: "2026-12-02", estimateMin: 30 }]]),
  goals: new Map([["g1", "Pass AWS Data Engineer"]]),
  planItems: new Map([["p1", { title: "dbt", status: "planned", targetDate: null }]]),
  experiences: new Map([["e1", "Data Engineer at Acme"]]),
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
