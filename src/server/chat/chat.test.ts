import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/server/db/client";
import { chatMessages, chatThreads, suggestions } from "@/server/db/schema";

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
