import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { eq } from "drizzle-orm";
import { snippets } from "@/server/db/schema";
import { updateSnippet } from "./snippets";
import {
  addEntry,
  addLink,
  createProject,
  getProject,
  isSnippetVisible,
  linkSnippet,
  listProjects,
  setProjectTags,
  startFrom,
  toolPage,
  updateProject,
  yearsLabel,
} from "./service";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

describe("finding projects", () => {
  it("search matches problems and says which one", () => {
    const p = createProject(db, { name: "Gateway" });
    addEntry(db, p.id, { kind: "problem", text: "Modbus timeout", solution: "Raise poll interval" });
    createProject(db, { name: "Other" });
    const r = listProjects(db, { q: "poll" });
    expect(r).toHaveLength(1);
    expect(r[0].project.id).toBe(p.id);
    expect(r[0].match).toBe("Problem: Modbus timeout");
    expect(listProjects(db, { q: "gateway" })[0].match).toBeNull();
  });

  it("search treats % and _ literally and does not duplicate", () => {
    const a = createProject(db, { name: "A", summary: "cut cost by 50%" });
    createProject(db, { name: "B", summary: "cut cost by 50" });
    expect(listProjects(db, { q: "50%" }).map((r) => r.project.id)).toEqual([a.id]);
    expect(listProjects(db, { q: "'" })).toEqual([]);
    expect(listProjects(db, { q: "_" })).toEqual([]);
    setProjectTags(db, a.id, ["cost tool"]);
    addEntry(db, a.id, { kind: "learning", text: "cost matters" });
    expect(listProjects(db, { q: "cost" })).toHaveLength(2);
    expect(listProjects(db, { q: "COST TOOL" })).toHaveLength(1);
  });

  it("search folds non-ASCII case both ways", () => {
    const a = createProject(db, { name: "CAFÉ Dashboard" });
    const b = createProject(db, { name: "Other", summary: "un café noir" });
    addEntry(db, b.id, { kind: "problem", text: "ÉCHEC réseau", solution: "x" });
    expect(listProjects(db, { q: "café" }).map((r) => r.project.id).sort()).toEqual([a.id, b.id].sort());
    expect(listProjects(db, { q: "CAFÉ" })).toHaveLength(2);
    expect(listProjects(db, { q: "échec" })[0].match).toBe("Problem: ÉCHEC réseau");
  });

  it("status and tag filters combine", () => {
    const a = createProject(db, { name: "A", status: "done" });
    const b = createProject(db, { name: "B", status: "in_progress" });
    setProjectTags(db, a.id, ["Python"]);
    setProjectTags(db, b.id, ["Python"]);
    expect(listProjects(db, { tagKey: "python" })).toHaveLength(2);
    expect(listProjects(db, { tagKey: "python", status: "done" }).map((r) => r.project.id)).toEqual([a.id]);
    expect(listProjects(db, { tagKey: "nope" })).toEqual([]);
  });

  it("yearsLabel", () => {
    const base = { status: "done" as const, targetDate: null };
    expect(yearsLabel({ ...base, startDate: "2023-01-01", endDate: "2025-06-01" })).toBe("2023–2025");
    expect(yearsLabel({ ...base, startDate: "2025-01-01", endDate: "2025-06-01" })).toBe("2025");
    expect(yearsLabel({ ...base, status: "in_progress", startDate: "2024-03-01", endDate: null })).toBe("2024–now");
    expect(yearsLabel({ ...base, startDate: null, endDate: null })).toBeNull();
  });

  it("tool page lists projects and years", () => {
    const a = createProject(db, { name: "A", startDate: "2023-02-01", endDate: "2023-09-01", status: "done" });
    const b = createProject(db, { name: "B", startDate: "2025-02-01", endDate: "2025-09-01", status: "done" });
    setProjectTags(db, a.id, ["ThingsBoard"]);
    setProjectTags(db, b.id, ["thingsboard"]);
    const t = toolPage(db, "thingsboard")!;
    expect(t.tag.name).toBe("ThingsBoard");
    expect(t.projects).toHaveLength(2);
    expect(t.years).toBe("2023–2025");
    expect(t.snippets).toEqual([]);
    expect(toolPage(db, "unknown")).toBeNull();
  });

  it("search matches a linked snippet title", () => {
    const p = createProject(db, { name: "Reports" });
    createProject(db, { name: "Other" });
    const s = db.insert(snippets).values({ title: "Daily Excel report", code: "x" }).returning().get();
    linkSnippet(db, p.id, s.id);
    const r = listProjects(db, { q: "excel" });
    expect(r.map((x) => x.project.id)).toEqual([p.id]);
    expect(r[0].match).toBe("Code: Daily Excel report");
  });

  it("a problem match wins over a snippet match for the shown line", () => {
    const p = createProject(db, { name: "Reports" });
    addEntry(db, p.id, { kind: "problem", text: "Excel locks the file", solution: "close it" });
    const s = db.insert(snippets).values({ title: "Excel export", code: "x" }).returning().get();
    linkSnippet(db, p.id, s.id);
    expect(listProjects(db, { q: "excel" })[0].match).toBe("Problem: Excel locks the file");
  });

  it("start from copies context, tags, hidden flag and snippet links but no entries or links", () => {
    const src = createProject(db, { name: "Src", context: "ctx", summary: "sum", status: "done" });
    updateProject(db, src.id, { hiddenFromClaude: true });
    setProjectTags(db, src.id, ["Python", "MQTT"]);
    addEntry(db, src.id, { kind: "learning", text: "l" });
    addLink(db, src.id, { label: "x", url: "https://example.com" });
    const s = db.insert(snippets).values({ title: "s", code: "x" }).returning().get();
    linkSnippet(db, src.id, s.id);
    updateSnippet(db, s.id, { hiddenFromClaude: false }); // owner cleared it; start-from must re-hide
    const n = startFrom(db, src.id, "New");
    expect(db.select().from(snippets).where(eq(snippets.id, s.id)).get()!.hiddenFromClaude).toBe(true);
    expect(isSnippetVisible(db, s.id)).toBe(false);
    expect(n.id).not.toBe(src.id);
    expect(n).toMatchObject({ name: "New", status: "planned", context: "ctx", summary: null, hiddenFromClaude: true });
    const d = getProject(db, n.id)!;
    expect(d.tags.map((t) => t.name).sort()).toEqual(["MQTT", "Python"]);
    expect(d.entries).toEqual([]);
    expect(d.links).toEqual([]);
    expect(d.snippets.map((x) => x.id)).toEqual([s.id]);
  });
});
