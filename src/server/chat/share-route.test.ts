import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { eq } from "drizzle-orm";
import { snippets } from "@/server/db/schema";
import { createProject, linkSnippet } from "@/server/projects/service";
import { createSnippet } from "@/server/projects/snippets";
import { chatBodySchema, prepareChatText } from "./service";

let db: Db;
beforeEach(() => {
  db = createDb(":memory:");
});

describe("prepareChatText", () => {
  it("passes text through without a share", () => {
    expect(prepareChatText(db, { text: "hello" })).toEqual({ text: "hello", share: null });
  });

  it("builds the text for a visible project", () => {
    const p = createProject(db, { name: "Lakehouse" });
    const r = prepareChatText(db, { text: "Q?", share: { kind: "project.ask", id: p.id } });
    if ("error" in r) throw new Error(r.error);
    expect(r.text).toContain("Lakehouse");
    expect(r.share?.projectIds).toEqual([p.id]);
  });

  it("refuses a hidden project with 409", () => {
    const p = createProject(db, { name: "Secret", hiddenFromClaude: true });
    expect(prepareChatText(db, { text: "Q?", share: { kind: "project.ask", id: p.id } })).toEqual({
      error: "This is hidden from Claude.",
      status: 409,
    });
  });

  const refused = { error: "This is hidden from Claude.", status: 409 };

  it("refuses a snippet with its own hidden flag", () => {
    const s = createSnippet(db, { title: "own", code: "x", hiddenFromClaude: true });
    expect(prepareChatText(db, { text: "Q?", share: { kind: "snippet.ask", id: s.id } })).toEqual(refused);
  });

  it("refuses a visible-flag snippet linked to a hidden project", () => {
    const p = createProject(db, { name: "Secret", hiddenFromClaude: true });
    const s = createSnippet(db, { title: "linked", code: "y" });
    linkSnippet(db, p.id, s.id);
    db.update(snippets).set({ hiddenFromClaude: false }).where(eq(snippets.id, s.id)).run();
    expect(prepareChatText(db, { text: "Q?", share: { kind: "snippet.ask", id: s.id } })).toEqual(refused);
  });

  it("refuses a missing target with 409", () => {
    const r = prepareChatText(db, { text: "Q?", share: { kind: "project.ask", id: "01ZZZZZZZZZZZZZZZZZZZZZZZZ" } });
    expect(r).toMatchObject({ status: 409 });
  });
});

describe("chatBodySchema", () => {
  const share = { kind: "project.ask", id: "01ZZZZZZZZZZZZZZZZZZZZZZZZ" };
  it("rejects a share question over 2,000 characters", () => {
    expect(chatBodySchema.safeParse({ mode: "advice", text: "x".repeat(2001), share }).success).toBe(false);
    expect(chatBodySchema.safeParse({ mode: "advice", text: "x".repeat(2000), share }).success).toBe(true);
  });
  it("still allows long text without a share", () => {
    expect(chatBodySchema.safeParse({ mode: "advice", text: "x".repeat(30_000) }).success).toBe(true);
  });
});
