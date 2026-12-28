import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { projects, projectSnippets, snippetTags, snippets } from "@/server/db/schema";
import { createProject, deleteProject, setProjectTags } from "./service";
import { snippetInput } from "./schemas";
import {
  createSnippet,
  deleteSnippet,
  getSnippet,
  listSnippets,
  setSnippetTags,
  snippetLanguages,
  unlinkSnippet,
  updateSnippet,
} from "./snippets";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

const make = (o: Record<string, unknown> = {}, projectId?: string) =>
  createSnippet(db, snippetInput.parse({ title: "t", code: "x", ...o }), projectId);

describe("snippets service", () => {
  it("stores code exactly as typed", () => {
    const s = createSnippet(db, snippetInput.parse({ title: "t", code: "  x = 1\n" }));
    expect(s.code).toBe("  x = 1\n");
  });
  it("refuses whitespace-only code", () => {
    expect(() => snippetInput.parse({ title: "t", code: "  \n" })).toThrow();
  });
  it("lower-cases and trims the language", () => {
    expect(snippetInput.parse({ title: "t", code: "x", language: " Python " }).language).toBe("python");
    expect(snippetInput.parse({ title: "t", code: "x", language: "  " }).language).toBeNull();
  });
  it("creating from a hidden project links it and hides it", () => {
    const p = createProject(db, { name: "p", hiddenFromClaude: true });
    const s = make({}, p.id);
    expect(getSnippet(db, s.id)!.projects.map((x) => x.id)).toEqual([p.id]);
    expect(getSnippet(db, s.id)!.snippet.hiddenFromClaude).toBe(true);
  });
  it("unlinking keeps the snippet and keeps it hidden", () => {
    const p = createProject(db, { name: "p", hiddenFromClaude: true });
    const s = make({}, p.id);
    unlinkSnippet(db, p.id, s.id);
    const d = getSnippet(db, s.id)!;
    expect(d.projects).toEqual([]);
    expect(d.snippet.hiddenFromClaude).toBe(true);
    expect(d.visible).toBe(false);
  });
  it("deleting a project keeps its snippets", () => {
    const p = createProject(db, { name: "p" });
    const s = make({}, p.id);
    deleteProject(db, p.id, false);
    const d = getSnippet(db, s.id)!;
    expect(d.snippet.id).toBe(s.id);
    expect(d.projects).toEqual([]);
  });
  it("getSnippet reports visible false when only a linked project is hidden", () => {
    const p = createProject(db, { name: "p" });
    const s = make({}, p.id);
    db.update(projects).set({ hiddenFromClaude: true }).where(eq(projects.id, p.id)).run();
    const d = getSnippet(db, s.id)!;
    expect(d.snippet.hiddenFromClaude).toBe(false);
    expect(d.visible).toBe(false);
  });
  it("search matches title, tags, adapt notes and code, ignoring case", () => {
    const a = make({ title: "Excel macro" });
    const b = make({ title: "b" });
    setSnippetTags(db, b.id, ["Excel"]);
    const c = make({ title: "c", adaptNotes: "swap the excel path" });
    const d = make({ title: "d", code: "open('EXCEL')" });
    make({ title: "other" });
    const ids = listSnippets(db, { q: "EXCEL" }).map((x) => x.snippet.id).sort();
    expect(ids).toEqual([a.id, b.id, c.id, d.id].sort());
    const e = make({ title: "CAFÉ" });
    expect(listSnippets(db, { q: "café" }).map((x) => x.snippet.id)).toEqual([e.id]);
  });
  it("language filter matches whatever case was typed", () => {
    const s = make({ language: "Python" });
    make({ language: "sql" });
    expect(listSnippets(db, { language: "Python" }).map((x) => x.snippet.id)).toEqual([s.id]);
    expect(snippetLanguages(db)).toEqual(["python", "sql"]);
  });
  it("snippet tags share the project tag list", () => {
    const p = createProject(db, { name: "p" });
    const [pt] = setProjectTags(db, p.id, ["Python"]);
    const s = make();
    const [st] = setSnippetTags(db, s.id, ["python"]);
    expect(st.id).toBe(pt.id);
  });
  it("deleteSnippet removes its links and tag rows", () => {
    const p = createProject(db, { name: "p" });
    const s = make({}, p.id);
    setSnippetTags(db, s.id, ["a"]);
    deleteSnippet(db, s.id);
    expect(db.select().from(snippets).all()).toEqual([]);
    expect(db.select().from(projectSnippets).all()).toEqual([]);
    expect(db.select().from(snippetTags).all()).toEqual([]);
  });
  it("updateSnippet patches and unknown ids throw", () => {
    const s = make();
    expect(updateSnippet(db, s.id, { title: "new" }).title).toBe("new");
    expect(() => updateSnippet(db, "nope", { title: "x" })).toThrow("Snippet nope not found");
    expect(() => deleteSnippet(db, "nope")).toThrow("Snippet nope not found");
    expect(() => setSnippetTags(db, "nope", [])).toThrow("Snippet nope not found");
    expect(getSnippet(db, "nope")).toBeNull();
  });
});
