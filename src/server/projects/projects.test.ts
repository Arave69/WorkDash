import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import {
  projectEntries,
  projectLinks,
  projectSnippets,
  projectTags,
  resumeBullets,
  snippets,
  tasks,
} from "@/server/db/schema";
import {
  addEntry,
  addLink,
  createProject,
  deleteProject,
  getProject,
  isSnippetVisible,
  linkSnippet,
  moveEntry,
  projectBulletsPrompt,
  setProjectTags,
  updateProject,
} from "./service";
import { entryInput, linkInput, projectPatchInput } from "./schemas";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

const snip = () => db.insert(snippets).values({ title: "s", code: "x" }).returning().get();

describe("projects service", () => {
  it("creates a project with defaults", () => {
    const p = createProject(db, { name: "ETL" });
    expect(p.status).toBe("planned");
    expect(p.hiddenFromClaude).toBe(false);
  });

  it("entries keep order per kind and move up and down", () => {
    const p = createProject(db, { name: "ETL" });
    addEntry(db, p.id, { kind: "problem", text: "a" });
    const b = addEntry(db, p.id, { kind: "problem", text: "b" });
    const c = addEntry(db, p.id, { kind: "problem", text: "c" });
    addEntry(db, p.id, { kind: "learning", text: "l" });
    const order = () => getProject(db, p.id)!.entries.filter((e) => e.kind === "problem").map((e) => e.text);
    expect(order()).toEqual(["a", "b", "c"]);
    moveEntry(db, b.id, "up");
    expect(order()).toEqual(["b", "a", "c"]);
    moveEntry(db, b.id, "up");
    expect(order()).toEqual(["b", "a", "c"]);
    moveEntry(db, b.id, "down");
    expect(order()).toEqual(["a", "b", "c"]);
    moveEntry(db, c.id, "down");
    expect(order()).toEqual(["a", "b", "c"]);
  });

  it("tags with different spelling are one tag", () => {
    const p = createProject(db, { name: "ETL" });
    const t = setProjectTags(db, p.id, ["Python", " python ", "PYTHON", "", "ThingsBoard"]);
    expect(t.map((x) => x.key).sort()).toEqual(["python", "thingsboard"]);
    expect(t.find((x) => x.key === "python")!.name).toBe("Python");
    const again = setProjectTags(db, p.id, ["python"]);
    expect(again).toHaveLength(1);
    expect(again[0].name).toBe("Python");
    expect(db.select().from(projectTags).all()).toHaveLength(1);
  });

  it("hiding a project hides its snippets for good", () => {
    const p = createProject(db, { name: "ETL" });
    const s = snip();
    linkSnippet(db, p.id, s.id);
    expect(isSnippetVisible(db, s.id)).toBe(true);
    updateProject(db, p.id, { hiddenFromClaude: true });
    deleteProject(db, p.id);
    expect(isSnippetVisible(db, s.id)).toBe(false);
  });

  it("linking a snippet to a hidden project hides it", () => {
    const p = createProject(db, { name: "ETL", hiddenFromClaude: true });
    const s = snip();
    linkSnippet(db, p.id, s.id);
    expect(isSnippetVisible(db, s.id)).toBe(false);
  });

  it("a snippet is hidden when any linked project is hidden", () => {
    const a = createProject(db, { name: "A" });
    const b = createProject(db, { name: "B", hiddenFromClaude: true });
    const s = snip();
    db.insert(projectSnippets)
      .values([
        { projectId: a.id, snippetId: s.id },
        { projectId: b.id, snippetId: s.id },
      ])
      .run();
    expect(isSnippetVisible(db, s.id)).toBe(false);
  });

  it("deleting a project keeps tasks and bullets unlinked", () => {
    const p = createProject(db, { name: "ETL" });
    const t = db.insert(tasks).values({ title: "t", projectId: p.id }).returning().get();
    const bu = db.insert(resumeBullets).values({ text: "b", projectId: p.id }).returning().get();
    addEntry(db, p.id, { kind: "learning", text: "l" });
    addLink(db, p.id, { label: "repo", url: "https://example.com" });
    setProjectTags(db, p.id, ["x"]);
    deleteProject(db, p.id);
    expect(db.select().from(tasks).where(eq(tasks.id, t.id)).get()!.projectId).toBeNull();
    expect(db.select().from(resumeBullets).where(eq(resumeBullets.id, bu.id)).get()!.projectId).toBeNull();
    expect(db.select().from(projectEntries).all()).toHaveLength(0);
    expect(db.select().from(projectLinks).all()).toHaveLength(0);
    expect(db.select().from(projectTags).all()).toHaveLength(0);
  });

  it("bullets prompt is built only for a visible project", () => {
    const p = createProject(db, { name: "Lakehouse" });
    addEntry(db, p.id, { kind: "outcome", text: "Cut load time 40%" });
    const prompt = projectBulletsPrompt(db, p.id);
    expect(prompt).toContain("Lakehouse");
    expect(prompt).toContain("Cut load time 40%");
    updateProject(db, p.id, { hiddenFromClaude: true });
    expect(projectBulletsPrompt(db, p.id)).toBeNull();
    expect(projectBulletsPrompt(db, "no-such-id")).toBeNull();
  });
});

describe("projects schemas", () => {
  it("accepts editing a project with a long migrated summary", () => {
    expect(projectPatchInput.safeParse({ name: "OEE", summary: "x".repeat(1000) }).success).toBe(true);
  });

  it("rejects whitespace-only entry text and link labels", () => {
    expect(entryInput.safeParse({ kind: "learning", text: "   " }).success).toBe(false);
    expect(linkInput.safeParse({ label: "  ", url: "https://x.test" }).success).toBe(false);
  });

  it("trims a solution and turns an empty one into null", () => {
    expect(entryInput.parse({ kind: "problem", text: " Slow ", solution: "  " })).toMatchObject({ text: "Slow", solution: null });
    expect(entryInput.parse({ kind: "problem", text: "Slow", solution: " Index " }).solution).toBe("Index");
  });
});
