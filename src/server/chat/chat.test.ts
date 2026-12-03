import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/server/db/client";
import { chatMessages, chatThreads, goals, suggestions } from "@/server/db/schema";

describe("chat tables", () => {
  it("deleting a thread removes its messages and suggestions", () => {
    const db = createDb(":memory:");
    const t = db.insert(chatThreads).values({ title: "T" }).returning().get();
    const m = db.insert(chatMessages).values({ threadId: t.id, role: "assistant", mode: "advice", content: "hi" }).returning().get();
    db.insert(suggestions).values({ messageId: m.id, type: "task.create", payload: { type: "task.create", payload: { title: "x" } } }).run();

    db.delete(chatThreads).where(eq(chatThreads.id, t.id)).run();

    expect(db.select().from(chatMessages).all()).toHaveLength(0);
    expect(db.select().from(suggestions).all()).toHaveLength(0);
  });
});

import { createThread, listMessages, sendMessage } from "./service";
import type { runClaude } from "@/server/claude/run";

type Run = typeof runClaude;
const done = (o: Partial<Awaited<ReturnType<Run>>> = {}) =>
  ({ type: "done", sessionId: "S1", text: "", isError: false, ...o }) as Awaited<ReturnType<Run>>;
const block = (items: unknown[]) => `Here.\n\`\`\`suggestions\n${JSON.stringify(items)}\n\`\`\``;

describe("sendMessage", () => {
  it("research turn resumes the research session and sends no context", async () => {
    const db = createDb(":memory:");
    db.insert(goals).values({ title: "SecretGoalTitle", horizon: "short" }).run();
    const t = createThread(db, "T");
    db.update(chatThreads).set({ adviceSessionId: "ADV", researchSessionId: "RES" }).where(eq(chatThreads.id, t.id)).run();
    let seen: Parameters<Run>[0] | undefined;
    const run: Run = async (o) => ((seen = o), done({ text: "ok", sessionId: "RES2" }));
    await sendMessage(db, { threadId: t.id, mode: "research", text: "hi", today: "2026-12-02", onEvent() {}, run });
    expect(seen?.resumeId).toBe("RES");
    expect(seen?.systemPrompt).not.toContain("SecretGoalTitle");
    const row = db.select().from(chatThreads).get()!;
    expect(row.researchSessionId).toBe("RES2");
    expect(row.adviceSessionId).toBe("ADV");
  });

  it("advice turn stores suggestions as pending", async () => {
    const db = createDb(":memory:");
    const t = createThread(db, "T");
    const run: Run = async () => done({ text: block([{ type: "task.create", payload: { title: "Do it" } }]) });
    const r = await sendMessage(db, { threadId: t.id, mode: "advice", text: "plan", today: "2026-12-02", onEvent() {}, run });
    expect(r.message.content).toBe("Here.");
    expect(r.suggestions).toHaveLength(1);
    expect(r.suggestions[0]).toMatchObject({ type: "task.create", status: "pending" });
    expect(listMessages(db, t.id)[1].suggestions).toHaveLength(1);
  });

  it("retries once without --resume when the stored session is gone", async () => {
    const db = createDb(":memory:");
    const t = createThread(db, "T");
    db.update(chatThreads).set({ adviceSessionId: "OLD" }).where(eq(chatThreads.id, t.id)).run();
    const calls: (string | null | undefined)[] = [];
    const run: Run = async (o) => {
      calls.push(o.resumeId);
      return o.resumeId
        ? done({ isError: true, error: "No conversation found with session ID: OLD", sessionId: null })
        : done({ text: "fresh answer", sessionId: "NEW" });
    };
    const r = await sendMessage(db, { threadId: t.id, mode: "advice", text: "hi", today: "2026-12-02", onEvent() {}, run });
    expect(calls).toEqual(["OLD", null]);
    expect(r.message).toMatchObject({ isError: false, content: "fresh answer" });
    expect(db.select().from(chatThreads).get()!.adviceSessionId).toBe("NEW");
  });

  it("saves the user message when the run fails", async () => {
    const db = createDb(":memory:");
    const t = createThread(db, "T");
    const run: Run = async () => done({ isError: true, error: "boom", sessionId: "BAD" });
    const r = await sendMessage(db, { threadId: t.id, mode: "advice", text: "hello", today: "2026-12-02", onEvent() {}, run });
    const msgs = listMessages(db, t.id);
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(r.message).toMatchObject({ isError: true });
    expect(r.message.content).toContain("boom");
    expect(r.suggestions).toHaveLength(0);
    expect(db.select().from(chatThreads).get()!.adviceSessionId).toBeNull();
  });
});
