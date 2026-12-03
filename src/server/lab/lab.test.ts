import { describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { chatThreads, labs, resumeBullets } from "@/server/db/schema";
import type { runClaude } from "@/server/claude/run";
import { labRequestSchema } from "./schemas";
import { deleteLab, generateLab, getLab, listLabs } from "./service";

const block = (o: object) => "Here is your lab.\n```lab\n" + JSON.stringify(o) + "\n```";
const good = { title: "Slow join", brief_md: "# Lab\n## Your task\nFix it.", setup_code: "CREATE TABLE t(a INT);", rubric_md: "- fast" };
const req = { scenarioType: "sql_optimize", cloud: "aws", difficulty: "easy" } as const;
const fake = (text: string, calls: Parameters<typeof runClaude>[0][] = []): typeof runClaude =>
  (async (o) => {
    calls.push(o);
    return { type: "done", sessionId: "s", text, isError: false };
  }) as typeof runClaude;

describe("lab generation", () => {
  it("rejects a lab block that fails validation", async () => {
    const db = createDb(":memory:");
    const { rubric_md: _r, ...bad } = good;
    await expect(generateLab(db, req, { run: fake(block(bad)) })).rejects.toThrow(/rubric_md/);
    expect(listLabs(db)).toHaveLength(0);
  });

  it("sql lab without setup_code is rejected", async () => {
    const db = createDb(":memory:");
    const { setup_code: _s, ...bad } = good;
    await expect(generateLab(db, req, { run: fake(block(bad)) })).rejects.toThrow(/setup_code/);
    expect(listLabs(db)).toHaveLength(0);
  });

  it("custom needs runtime and topic", () => {
    const base = { scenarioType: "custom", cloud: "none", difficulty: "hard" };
    expect(labRequestSchema.safeParse(base).success).toBe(false);
    expect(labRequestSchema.safeParse({ ...base, runtime: "text" }).success).toBe(false);
    expect(labRequestSchema.safeParse({ ...base, topic: "x" }).success).toBe(false);
    expect(labRequestSchema.safeParse({ ...base, runtime: "text", topic: "x" }).success).toBe(true);
  });

  it("generateLab uses research mode", async () => {
    const db = createDb(":memory:");
    const calls: Parameters<typeof runClaude>[0][] = [];
    const lab = await generateLab(db, req, { run: fake(block(good), calls) });
    expect(calls[0].mode).toBe("research");
    expect(calls[0].resumeId).toBeUndefined();
    expect(calls[0].systemPrompt).toContain("DuckDB");
    expect(lab).toMatchObject({ status: "active", runtime: "sql", title: "Slow join", threadId: null });
    expect(getLab(db, lab.id)?.id).toBe(lab.id);
  });

  it("deleteLab clears bullet lab ids and its thread", async () => {
    const db = createDb(":memory:");
    const lab = await generateLab(db, req, { run: fake(block(good)) });
    const t = db.insert(chatThreads).values({ title: "Lab review" }).returning().get();
    db.update(labs).set({ threadId: t.id }).run();
    const b = db.insert(resumeBullets).values({ text: "x", labId: lab.id }).returning().get();
    deleteLab(db, lab.id);
    expect(listLabs(db)).toHaveLength(0);
    expect(db.select().from(chatThreads).all()).toHaveLength(0);
    expect(db.select().from(resumeBullets).get()?.labId).toBeNull();
    expect(b.labId).toBe(lab.id);
  });
});
