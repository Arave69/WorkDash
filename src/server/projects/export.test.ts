import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { snippets } from "@/server/db/schema";
import { projectMarkdown } from "./export";
import { addEntry, addLink, createProject, getProject, linkSnippet, setProjectTags } from "./service";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

function full() {
  const p = createProject(db, { name: "Indkom", summary: "Sum", context: "Ctx", status: "done", startDate: "2023-01-01", endDate: "2025-01-01" });
  setProjectTags(db, p.id, ["Python", "MQTT"]);
  addEntry(db, p.id, { kind: "problem", text: "Modbus timeout", solution: "Raise poll interval" });
  addEntry(db, p.id, { kind: "learning", text: "Log early" });
  addEntry(db, p.id, { kind: "outcome", text: "Cut cost 50%" });
  addLink(db, p.id, { label: "Repo", url: "https://example.com/r" });
  const s = db.insert(snippets).values({ title: "Poller", language: "python", code: "print(1)" }).returning().get();
  linkSnippet(db, p.id, s.id);
  return p.id;
}

describe("projectMarkdown", () => {
  it("has the sections in order", () => {
    const md = projectMarkdown(getProject(db, full())!, { includeCode: false });
    const heads = ["# Indkom", "## Stack", "## Problems and fixes", "## What I learned", "## Outcomes", "## Links", "## Code"];
    const at = heads.map((h) => md.indexOf(h));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(md).toContain("Sum");
    expect(md).toContain("Ctx");
    expect(md).toContain("2023–2025");
    expect(md).toContain("MQTT, Python");
    expect(md).toContain("Raise poll interval");
    expect(md).toContain("[Repo](https://example.com/r)");
  });

  it("puts the link of a learning or outcome after its text", () => {
    const p = createProject(db, { name: "Linked" });
    addEntry(db, p.id, { kind: "learning", text: "L", url: "https://x.test/" });
    addEntry(db, p.id, { kind: "outcome", text: "O", url: "https://y.test/" });
    const md = projectMarkdown(getProject(db, p.id)!, { includeCode: false });
    expect(md).toContain("- L (https://x.test/)");
    expect(md).toContain("- O (https://y.test/)");
  });

  it("code is left out unless asked", () => {
    const d = getProject(db, full())!;
    const off = projectMarkdown(d, { includeCode: false });
    expect(off).toContain("Poller");
    expect(off).not.toContain("print(1)");
    expect(projectMarkdown(d, { includeCode: true })).toContain("```python\nprint(1)\n```");
  });

  it("uses a longer fence when the code contains a fence", () => {
    const p = createProject(db, { name: "Docs" });
    const code = "# T\n```js\nx\n```\n";
    const s = db.insert(snippets).values({ title: "Readme", language: "markdown", code }).returning().get();
    linkSnippet(db, p.id, s.id);
    const md = projectMarkdown(getProject(db, p.id)!, { includeCode: true });
    expect(md).toContain("````markdown\n" + code + "\n````");
    expect(md.match(/^`{4,}/gm)).toHaveLength(2);
  });

  it("omits empty sections", () => {
    const p = createProject(db, { name: "Bare" });
    const md = projectMarkdown(getProject(db, p.id)!, { includeCode: true });
    expect(md.trim()).toBe("# Bare");
  });
});
