import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/server/db/client";
import { briefings, chatThreads, labs, radarItems } from "@/server/db/schema";

const item = { title: "News", url: "https://example.com/a", category: "mcp" } as const;

describe("phase 3 tables", () => {
  it("radar url is unique", () => {
    const db = createDb(":memory:");
    db.insert(radarItems).values(item).run();
    expect(() => db.insert(radarItems).values({ ...item, title: "Again" }).run()).toThrow(/UNIQUE/);
  });

  it("deleting a briefing keeps its items", () => {
    const db = createDb(":memory:");
    const b = db.insert(briefings).values({ contentMd: "# Brief", citations: [{ title: "A", url: "https://a.test" }] }).returning().get();
    db.insert(radarItems).values({ ...item, briefingId: b.id }).run();

    db.delete(briefings).where(eq(briefings.id, b.id)).run();

    const rows = db.select().from(radarItems).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].briefingId).toBeNull();
    expect(rows[0].status).toBe("new");
  });

  it("deleting a chat thread clears labs.thread_id", () => {
    const db = createDb(":memory:");
    const t = db.insert(chatThreads).values({ title: "Review" }).returning().get();
    db.insert(labs)
      .values({
        scenarioType: "sql_optimize",
        cloud: "none",
        difficulty: "easy",
        runtime: "sql",
        title: "Slow join",
        briefMd: "Fix it",
        rubricMd: "Fast",
        threadId: t.id,
      })
      .run();

    db.delete(chatThreads).where(eq(chatThreads.id, t.id)).run();

    const lab = db.select().from(labs).get()!;
    expect(lab.threadId).toBeNull();
    expect(lab.status).toBe("active");
  });
});
