import { describe, expect, it } from "vitest";
import { createDb } from "@/server/db/client";
import { goals, radarItems, rssFeeds } from "@/server/db/schema";
import type { StreamEvent } from "@/server/claude/run";
import { RadarBusyError, refreshRadar } from "./refresh";

type Done = Extract<StreamEvent, { type: "done" }>;
const ok = (text: string): Done => ({ type: "done", sessionId: "s", text, isError: false });
const reply = (items: unknown[]) =>
  "Here.\n```radar\n" + JSON.stringify({ briefing_md: "# B", citations: [], items }) + "\n```";
const item = { title: "Claude news", url: "https://x.test/a", category: "claude_model" };
const rssXml = `<?xml version="1.0"?><rss version="2.0"><channel><title>F</title><item><title>Feed one</title><link>https://f.test/1</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
const fetchOk = (async () => new Response(rssXml)) as unknown as typeof fetch;
const today = "2026-12-03";

describe("refreshRadar", () => {
  it("a second refresh while one runs is rejected", async () => {
    const db = createDb(":memory:");
    let release!: (d: Done) => void;
    const slow = () => new Promise<Done>((r) => (release = r));
    const first = refreshRadar(db, { today, run: slow });
    await expect(refreshRadar(db, { today, run: slow })).rejects.toBeInstanceOf(RadarBusyError);
    release(ok(reply([])));
    await first;
    await expect(refreshRadar(db, { today, run: async () => ok(reply([])) })).resolves.toBeTruthy();
  });

  it("stores claude items and feed items together", async () => {
    const db = createDb(":memory:");
    db.insert(rssFeeds).values({ name: "F", url: "https://f.test/rss" }).run();
    const r = await refreshRadar(db, { today, run: async () => ok(reply([item])), fetchImpl: fetchOk });
    expect(r).toMatchObject({ added: 2, dropped: 0, feedErrors: 0 });
    expect(db.select().from(radarItems).all()).toHaveLength(2);
  });

  it("claude failure with feed items still saves the feed items", async () => {
    const db = createDb(":memory:");
    db.insert(rssFeeds).values({ name: "F", url: "https://f.test/rss" }).run();
    const run = async (): Promise<Done> => ({ ...ok(""), isError: true, error: "boom" });
    const r = await refreshRadar(db, { today, run, fetchImpl: fetchOk });
    expect(r.added).toBe(1);
    expect(r.claudeError).toBe("boom");
    await expect(refreshRadar(createDb(":memory:"), { today, run })).rejects.toThrow("boom");
  });

  it("uses research mode and no private context", async () => {
    const db = createDb(":memory:");
    db.insert(goals).values({ title: "Secret goal xyz", horizon: "short" }).run();
    let seen: { mode: string; systemPrompt: string; resumeId?: string | null } | undefined;
    await refreshRadar(db, {
      today,
      run: async (o) => ((seen = o), ok(reply([]))),
    });
    expect(seen?.mode).toBe("research");
    expect(seen?.systemPrompt).not.toContain("Secret goal xyz");
    expect(seen?.resumeId).toBeUndefined();
  });

  it("keeps feed errors when claude and the feeds both fail", async () => {
    const db = createDb(":memory:");
    db.insert(rssFeeds).values({ name: "F", url: "https://f.test/rss" }).run();
    const run = async (): Promise<Done> => ({ ...ok(""), isError: true, error: "boom" });
    const fetchBad = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    await expect(refreshRadar(db, { today, run, fetchImpl: fetchBad })).rejects.toThrow(/boom.*1 feed also failed/);
    expect(db.select().from(rssFeeds).get()?.lastError).toBe("HTTP 500");
  });
});
