import { describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { createProject } from "@/server/projects/service";
import { createTask } from "@/server/tasks/service";
import { describeSuggestion } from "./describe";
import { buildLookup } from "./lookup";

describe("buildLookup", () => {
  it("never lets a hidden project's name or task title onto a card", () => {
    const db = createDb(":memory:");
    const hidden = createProject(db, { name: "Indkom NDA", hiddenFromClaude: true });
    const visible = createProject(db, { name: "Lakehouse" });
    const task = createTask(db, { title: "Fix Indkom calc", projectId: hidden.id });
    const lookup = buildLookup(db);
    const text = (d: { title: string; lines: string[] }) => [d.title, ...d.lines].join("\n");

    const h = describeSuggestion({ type: "task.create", payload: { title: "Add tests", projectId: hidden.id } }, lookup);
    expect(h.lines).toContain("Project: hidden from Claude");
    expect(text(h)).not.toContain("Indkom NDA");

    const v = describeSuggestion({ type: "task.create", payload: { title: "Add tests", projectId: visible.id } }, lookup);
    expect(v.lines).toContain("Project: Lakehouse");

    const u = describeSuggestion({ type: "task.update", payload: { id: task.id, status: "done" } }, lookup);
    expect(u.title).toBe("Update a task in a hidden project");
    expect(text(u)).not.toContain("Fix Indkom calc");
  });
});
