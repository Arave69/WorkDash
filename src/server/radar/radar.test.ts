import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/server/db/client";
import { radarItems, rssFeeds, tasks } from "@/server/db/schema";
import { parseRadarReply } from "./schemas";
import { dismissItem, makeGoalFromItem, saveItemAsTask, saveRefresh } from "./service";
import { fetchFeedItems } from "./rss";

const reply = (items: unknown[]) =>
  "Here.\n```radar\n" + JSON.stringify({ briefing_md: "# B", citations: [{ title: "A", url: "https://a.test" }], items }) + "\n```";
const good = { title: "Claude news", url: "https://x.test/a", category: "claude_model", published_at: "2026-12-01" };

const rss = (items: { title: string; link: string; date: Date }[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>F</title>${items
    .map((i) => `<item><title>${i.title}</title><link>${i.link}</link><pubDate>${i.date.toUTCString()}</pubDate></item>`)
    .join("")}</channel></rss>`;
const days = (n: number) => new Date(Date.now() - n * 86_400_000);
const feed = (db: ReturnType<typeof createDb>, name: string, url: string) =>
  db.insert(rssFeeds).values({ name, url }).returning().get();

describe("parseRadarReply", () => {
  it("drops items with non-http urls", () => {
    const r = parseRadarReply(reply([good, { ...good, url: "javascript:alert(1)" }, { ...good, url: "ftp://x.test/f" }]));
    expect(r.items).toHaveLength(1);
    expect(r.dropped).toBe(2);
    expect(r.briefing?.contentMd).toBe("# B");
  });

  it("returns an error when the reply has no radar block", () => {
    const r = parseRadarReply("just prose");
    expect(r.error).toBeTruthy();
    expect(r.briefing).toBeNull();
    expect(r.items).toEqual([]);
  });

  it("bad published_at becomes null", () => {
    const r = parseRadarReply(reply([{ ...good, published_at: "Dec 1" }]));
    expect(r.dropped).toBe(0);
    expect(r.items[0].publishedAt).toBeNull();
  });

  it("one bad citation keeps the briefing and items", () => {
    const text =
      "```radar" + String.fromCharCode(10) +
      JSON.stringify({ briefing_md: "# B", citations: [{ title: "A", url: "https://a.test" }, { title: "x", url: "javascript:1" }, 5], items: [good] }) +
      String.fromCharCode(10) + "```";
    const r = parseRadarReply(text);
    expect(r.error).toBeUndefined();
    expect(r.briefing?.citations).toEqual([{ title: "A", url: "https://a.test" }]);
    expect(r.items).toHaveLength(1);
  });

  it("over-long briefing is truncated", () => {
    const text = "```radar" + String.fromCharCode(10) + JSON.stringify({ briefing_md: "x".repeat(13000), citations: [], items: [{ ...good, summary: "s".repeat(2000) }] }) + String.fromCharCode(10) + "```";
    const r = parseRadarReply(text);
    expect(r.briefing?.contentMd).toHaveLength(12000);
    expect(r.items[0].summary).toHaveLength(1000);
  });
});

describe("saveRefresh", () => {
  it("dedupes by normalized url and keeps existing status", () => {
    const db = createDb(":memory:");
    const first = parseRadarReply(reply([good]));
    saveRefresh(db, { briefing: first.briefing, items: first.items, feedItems: [], feedResults: [] });
    const row = db.select().from(radarItems).get()!;
    dismissItem(db, row.id);

    const again = parseRadarReply(reply([{ ...good, url: "https://x.test/a?utm_source=x" }]));
    const res = saveRefresh(db, { briefing: again.briefing, items: again.items, feedItems: [], feedResults: [] });

    const rows = db.select().from(radarItems).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("dismissed");
    expect(res.added).toBe(0);
  });

  it("a failing feed does not fail the merge", async () => {
    const db = createDb(":memory:");
    const bad = feed(db, "Bad", "https://bad.test/rss");
    const ok = feed(db, "Ok", "https://ok.test/rss");
    const fetchImpl = (async (u: string | URL | Request) =>
      String(u).includes("bad.test")
        ? Promise.reject(new Error("boom"))
        : new Response(rss([
            { title: "One", link: "https://ok.test/1", date: days(1) },
            { title: "Two", link: "https://ok.test/2", date: days(2) },
          ]))) as typeof fetch;

    const { items, errors } = await fetchFeedItems([bad, ok], fetchImpl);
    expect(items).toHaveLength(2);
    expect(errors).toHaveLength(1);

    const feedResults = [bad, ok].map((f) => ({ feedId: f.id, error: errors.find((e) => e.feedId === f.id)?.error ?? null }));
    const res = saveRefresh(db, { briefing: null, items: [], feedItems: items, feedResults });
    expect(res).toEqual({ briefingId: null, added: 2 });
    expect(db.select().from(rssFeeds).where(eq(rssFeeds.id, bad.id)).get()!.lastError).toContain("boom");
    expect(db.select().from(rssFeeds).where(eq(rssFeeds.id, ok.id)).get()!.lastError).toBeNull();
    expect(db.select().from(radarItems).all().every((i) => i.feedId === ok.id && i.sourceName === "Ok" && i.category === "other")).toBe(true);
  });
});

describe("fetchFeedItems", () => {
  it("skips feed items older than 14 days", async () => {
    const db = createDb(":memory:");
    const f = feed(db, "F", "https://f.test/rss");
    const xml = rss([
      { title: "New", link: "https://f.test/new", date: days(1) },
      { title: "Old", link: "https://f.test/old", date: days(30) },
    ]);
    const { items } = await fetchFeedItems([f], (async () => new Response(xml)) as typeof fetch);
    expect(items.map((i) => i.title)).toEqual(["New"]);
    expect(items[0].publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rejects a body over 2 MB", async () => {
    const db = createDb(":memory:");
    const f = feed(db, "F", "https://f.test/rss");
    const big = "x".repeat(2 * 1024 * 1024 + 10);
    const { items, errors } = await fetchFeedItems([f], (async () => new Response(big)) as typeof fetch);
    expect(items).toEqual([]);
    expect(errors[0].error).toMatch(/2 MB/);
  });
});

describe("owner actions", () => {
  it("saveItemAsTask creates a radar task scheduled today", () => {
    const db = createDb(":memory:");
    const it = db.insert(radarItems).values({ title: "T", url: "https://x.test/t", summary: "S", category: "mcp" }).returning().get();
    saveItemAsTask(db, it.id, "2026-12-03");
    const t = db.select().from(tasks).get()!;
    expect(t).toMatchObject({ title: "Learn: T", notes: "https://x.test/t\n\nS", source: "radar", scheduledFor: "2026-12-03" });
    expect(db.select().from(radarItems).get()!.status).toBe("saved");
  });

  it("makeGoalFromItem saves the item", () => {
    const db = createDb(":memory:");
    const it = db.insert(radarItems).values({ title: "T", url: "https://x.test/t", category: "mcp" }).returning().get();
    expect(makeGoalFromItem(db, it.id).horizon).toBe("short");
    expect(db.select().from(radarItems).get()!.status).toBe("saved");
  });
});
