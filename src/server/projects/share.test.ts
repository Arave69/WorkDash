import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { chatThreads, claudeShares, projects, snippets } from "@/server/db/schema";
import { createThread, deleteThread } from "@/server/chat/service";
import { createNote } from "@/server/day/notes";
import { DRAFT_PROJECT_BULLETS_PROMPT } from "@/lib/prompts";
import { addEntry, addLink, createProject, linkSnippet, setProjectTags, updateProject } from "./service";
import { createSnippet } from "./snippets";
import { SHARE_KINDS, shareInput } from "./schemas";
import { buildShareMessage, recordShares, sharedChats } from "./share";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

const Q = "What should I reuse from this for a new project?";
const at = (id: string, updatedAt: number) => db.update(projects).set({ updatedAt }).where(eq(projects.id, id)).run();

describe("buildShareMessage: refusals", () => {
  it.each(["project.ask", "project.outcomes", "project.similar", "project.bullets"] as const)("%s refuses a hidden project and a missing id", (kind) => {
    const p = createProject(db, { name: "Secret client" });
    addEntry(db, p.id, { kind: "problem", text: "NDA problem" });
    updateProject(db, p.id, { hiddenFromClaude: true });
    expect(buildShareMessage(db, { kind, id: p.id }, Q)).toBeNull();
    expect(buildShareMessage(db, { kind, id: "no-such-id" }, Q)).toBeNull();
  });

  it("snippet.ask refuses a hidden, a missing, and a visible-flag snippet linked to a hidden project", () => {
    const own = createSnippet(db, { title: "own", code: "x", hiddenFromClaude: true });
    expect(buildShareMessage(db, { kind: "snippet.ask", id: own.id }, Q)).toBeNull();
    expect(buildShareMessage(db, { kind: "snippet.ask", id: "no-such-id" }, Q)).toBeNull();
    const p = createProject(db, { name: "Secret", hiddenFromClaude: true });
    const s = createSnippet(db, { title: "linked", code: "y" });
    linkSnippet(db, p.id, s.id);
    // Own flag back off (sticky hiding set it), but the link to the hidden project still hides it.
    flagOff(s.id);
    expect(buildShareMessage(db, { kind: "snippet.ask", id: s.id }, Q)).toBeNull();
  });

  it("shareInput accepts only known kinds", () => {
    expect(SHARE_KINDS).toHaveLength(5);
    expect(shareInput.safeParse({ kind: "project.ask", id: "a" }).success).toBe(true);
    expect(shareInput.safeParse({ kind: "project.delete", id: "a" }).success).toBe(false);
    expect(shareInput.safeParse({ kind: "snippet.ask", id: "" }).success).toBe(false);
  });
});

const flagOff = (id: string) => db.update(snippets).set({ hiddenFromClaude: false }).where(eq(snippets.id, id)).run();

describe("buildShareMessage: project.ask", () => {
  it("sends a note saved on a visible project without its link, and never a note without a project", () => {
    const p = createProject(db, { name: "Lakehouse" });
    const note = { day: "2026-12-07", kind: "learning", taskId: null } as const;
    createNote(db, { ...note, text: "Partition by date", url: "https://note.test/a", projectId: p.id });
    createNote(db, { ...note, text: "Only for the log", url: "https://note.test/b", projectId: null });
    const { text } = buildShareMessage(db, { kind: "project.ask", id: p.id }, Q)!;
    expect(text).toContain("Partition by date");
    for (const s of ["note.test", "Only for the log"]) expect(text).not.toContain(s);
  });

  it("leads with the question and sends visible content only", () => {
    const p = createProject(db, { name: "Lakehouse", summary: "Moved ETL to Delta", context: "Acme", status: "done", startDate: "2023-01-01", endDate: "2024-06-01" });
    setProjectTags(db, p.id, ["Spark"]);
    addEntry(db, p.id, { kind: "problem", text: "Slow joins", solution: "Broadcast the small table" });
    addEntry(db, p.id, { kind: "learning", text: "Partition by date" });
    addEntry(db, p.id, { kind: "outcome", text: "Cut load time 40%" });
    addLink(db, p.id, { label: "Repo", url: "https://git.test/lake" });
    const shown = createSnippet(db, { title: "Upsert helper", language: "python", code: "a".repeat(5000), adaptNotes: "Change the key" }, p.id);
    const hidden = createSnippet(db, { title: "Client secret helper", code: "SECRET_CODE", hiddenFromClaude: true }, p.id);
    // Visible by its own flag, but linked to another, hidden project.
    const other = createProject(db, { name: "Other NDA", hiddenFromClaude: true });
    const viaHidden = createSnippet(db, { title: "Shared NDA helper", code: "NDA_CODE" }, p.id);
    linkSnippet(db, other.id, viaHidden.id);
    flagOff(viaHidden.id);

    const m = buildShareMessage(db, { kind: "project.ask", id: p.id }, Q)!;
    expect(m.text.startsWith(Q)).toBe(true);
    for (const s of ["Lakehouse", "Done", "2023–2024", "Acme", "Moved ETL to Delta", "Spark", "Slow joins", "Broadcast the small table", "Partition by date", "Cut load time 40%", "Repo", "https://git.test/lake", "Upsert helper", "python", "Change the key"]) {
      expect(m.text).toContain(s);
    }
    expect(m.text).toContain(`${"a".repeat(3000)}…(cut)`);
    expect(m.text).not.toContain("a".repeat(3001));
    for (const s of ["Client secret helper", "SECRET_CODE", "Shared NDA helper", "NDA_CODE", "Other NDA"]) expect(m.text).not.toContain(s);
    expect(m.projectIds).toEqual([p.id]);
    expect(m.snippetIds).toEqual([shown.id]);
    expect(m.snippetIds).not.toContain(hidden.id);
  });

  it("strips line breaks and control characters from single-line fields", () => {
    const p = createProject(db, { name: "Line\nbreak\u0007name" });
    const m = buildShareMessage(db, { kind: "project.ask", id: p.id }, Q)!;
    expect(m.text).toContain("Line break name");
  });
});

describe("buildShareMessage: snippet.ask", () => {
  it("sends title, language, adapt notes and code cut at 12,000", () => {
    const s = createSnippet(db, { title: "Big", language: "sql", code: "b".repeat(13000), adaptNotes: "Swap schema" });
    const m = buildShareMessage(db, { kind: "snippet.ask", id: s.id }, "How do I use this?")!;
    expect(m.text.startsWith("How do I use this?")).toBe(true);
    for (const x of ["Big", "sql", "Swap schema", `${"b".repeat(12000)}…(cut)`]) expect(m.text).toContain(x);
    expect(m.text).not.toContain("b".repeat(12001));
    expect(m).toMatchObject({ projectIds: [], snippetIds: [s.id] });
  });

  it("keeps multi-line code exact", () => {
    const code = "def f():\n\treturn 1\n";
    const s = createSnippet(db, { title: "f", code });
    expect(buildShareMessage(db, { kind: "snippet.ask", id: s.id }, Q)!.text).toContain(code);
  });
});

describe("buildShareMessage: project.outcomes", () => {
  it("sends learnings and problems and asks for project_entry.create outcome cards", () => {
    const p = createProject(db, { name: "OEE" });
    addEntry(db, p.id, { kind: "learning", text: "Use takt time" });
    addEntry(db, p.id, { kind: "problem", text: "Bad sensor", solution: "Debounce" });
    const m = buildShareMessage(db, { kind: "project.outcomes", id: p.id }, "ignored question")!;
    for (const x of ["Use takt time", "Bad sensor", "Debounce", "project_entry.create", '"kind": "outcome"', p.id]) expect(m.text).toContain(x);
    expect(m.text).not.toContain("ignored question");
    expect(m).toMatchObject({ projectIds: [p.id], snippetIds: [] });
  });
});

describe("buildShareMessage: project.similar", () => {
  it("lists other visible projects newest first and leaves out hidden ones", () => {
    const p = createProject(db, { name: "Now" });
    addEntry(db, p.id, { kind: "problem", text: "Duplicate rows" });
    const old = createProject(db, { name: "Old one" });
    addEntry(db, old.id, { kind: "problem", text: "Old problem", solution: "Old fix" });
    const recent = createProject(db, { name: "Recent one" });
    addEntry(db, recent.id, { kind: "problem", text: "Recent problem", solution: "Recent fix" });
    const secret = createProject(db, { name: "Secret one" });
    addEntry(db, secret.id, { kind: "problem", text: "Secret problem", solution: "Secret fix" });
    updateProject(db, secret.id, { hiddenFromClaude: true });
    const empty = createProject(db, { name: "No problems" });
    at(old.id, 1000);
    at(recent.id, 3000);
    at(secret.id, 4000);
    at(empty.id, 5000);

    const m = buildShareMessage(db, { kind: "project.similar", id: p.id }, "ignored")!;
    expect(m.text).toContain("Duplicate rows");
    expect(m.text.indexOf("Recent problem")).toBeGreaterThan(-1);
    expect(m.text.indexOf("Recent problem")).toBeLessThan(m.text.indexOf("Old problem"));
    expect(m.text).toContain("Old fix");
    for (const x of ["Secret", "No problems", "ignored"]) expect(m.text).not.toContain(x);
    expect(m.projectIds).toEqual([p.id, recent.id, old.id]);
    expect(m.text.trimEnd().split("\n").at(-1)).toMatch(/fixes apply/i);
  });

  it("stays under 38,000 characters, whole projects only, and records exactly what it sent", () => {
    const p = createProject(db, { name: "Target" });
    addEntry(db, p.id, { kind: "problem", text: "Mine" });
    const others = Array.from({ length: 30 }, (_, i) => {
      const o = createProject(db, { name: `Past ${String(i).padStart(2, "0")}` });
      addEntry(db, o.id, { kind: "problem", text: `Problem of ${o.name} ${"x".repeat(980)}`, solution: "y".repeat(1000) });
      at(o.id, 10_000 + i); // higher i is newer
      return o;
    });
    const m = buildShareMessage(db, { kind: "project.similar", id: p.id }, Q)!;
    expect(m.text.length).toBeLessThan(38_000);
    const included = others.filter((o) => m.text.includes(o.name));
    expect(included.length).toBeGreaterThan(5);
    expect(included.length).toBeLessThan(30);
    expect(m.projectIds).toEqual([p.id, ...included.map((o) => o.id).reverse()]);
    // Newest first, no gaps: the newest ones are in, the oldest ones are out.
    expect(m.text).toContain("Past 29");
    expect(m.text).not.toContain("Past 00");
    for (const o of included) expect(m.text).toContain(`Problem of ${o.name} ${"x".repeat(980)}`);
  });
});

describe("buildShareMessage: project.bullets", () => {
  it("is the phase-1 bullets prompt for a visible project, null once hidden or unknown", () => {
    const p = createProject(db, { name: "Lakehouse" });
    addEntry(db, p.id, { kind: "outcome", text: "Cut load time 40%" });
    const m = buildShareMessage(db, { kind: "project.bullets", id: p.id }, "ignored")!;
    expect(m.text).toBe(DRAFT_PROJECT_BULLETS_PROMPT(p, ["Cut load time 40%"]));
    expect(m.text).toContain("Lakehouse");
    expect(m.text).toContain("Cut load time 40%");
    expect(m).toMatchObject({ projectIds: [p.id], snippetIds: [] });
    updateProject(db, p.id, { hiddenFromClaude: true });
    expect(buildShareMessage(db, { kind: "project.bullets", id: p.id }, Q)).toBeNull();
    expect(buildShareMessage(db, { kind: "project.bullets", id: "no-such-id" }, Q)).toBeNull();
  });
});

describe("recordShares and sharedChats", () => {
  it("lists a thread once for two shares, newest first, and cascades on thread delete", () => {
    const p = createProject(db, { name: "P" });
    const s = createSnippet(db, { title: "S", code: "x" }, p.id);
    const t1 = createThread(db, "first");
    const t2 = createThread(db, "second");
    db.update(chatThreads).set({ createdAt: 1 }).where(eq(chatThreads.id, t1.id)).run();
    db.update(chatThreads).set({ createdAt: 2 }).where(eq(chatThreads.id, t2.id)).run();
    const m = buildShareMessage(db, { kind: "project.ask", id: p.id }, Q)!;
    recordShares(db, t1.id, m);
    recordShares(db, t1.id, m);
    recordShares(db, t2.id, m);
    expect(sharedChats(db, { projectId: p.id })).toEqual([
      { id: t2.id, title: "second" },
      { id: t1.id, title: "first" },
    ]);
    expect(sharedChats(db, { snippetId: s.id }).map((t) => t.id)).toEqual([t2.id, t1.id]);
    deleteThread(db, t1.id);
    expect(db.select().from(claudeShares).where(eq(claudeShares.threadId, t1.id)).all()).toEqual([]);
    expect(sharedChats(db, { projectId: p.id })).toEqual([{ id: t2.id, title: "second" }]);
  });

  it("project lookup also finds chats that got a snippet linked to it, once", () => {
    const p = createProject(db, { name: "P" });
    const s = createSnippet(db, { title: "S", code: "x" }, p.id);
    const t1 = createThread(db, "snippet only");
    const t2 = createThread(db, "both");
    const t3 = createThread(db, "unrelated");
    const other = createSnippet(db, { title: "Other", code: "y" });
    db.update(chatThreads).set({ createdAt: 1 }).where(eq(chatThreads.id, t1.id)).run();
    db.update(chatThreads).set({ createdAt: 2 }).where(eq(chatThreads.id, t2.id)).run();
    recordShares(db, t1.id, buildShareMessage(db, { kind: "snippet.ask", id: s.id }, Q)!);
    recordShares(db, t2.id, buildShareMessage(db, { kind: "snippet.ask", id: s.id }, Q)!);
    recordShares(db, t2.id, buildShareMessage(db, { kind: "project.ask", id: p.id }, Q)!);
    recordShares(db, t3.id, buildShareMessage(db, { kind: "snippet.ask", id: other.id }, Q)!);
    expect(sharedChats(db, { projectId: p.id })).toEqual([
      { id: t2.id, title: "both" },
      { id: t1.id, title: "snippet only" },
    ]);
  });

  it("fences code containing backticks with a longer fence", () => {
    const code = "a\n```js\nb\n```\n";
    const s = createSnippet(db, { title: "md", code });
    const text = buildShareMessage(db, { kind: "snippet.ask", id: s.id }, Q)!.text;
    expect(text).toContain(`\n\`\`\`\`\n${code}\n\`\`\`\``);
  });

  it("writes nothing for an empty message", () => {
    const t = createThread(db, "t");
    recordShares(db, t.id, { text: "x", projectIds: [], snippetIds: [] });
    expect(db.select().from(claudeShares).all()).toEqual([]);
  });
});
