import { desc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { briefings, radarItems, rssFeeds, type Briefing, type RadarItem, type RssFeed } from "@/server/db/schema";
import { createTask } from "@/server/tasks/service";
import { createGoal } from "@/server/goals/service";
import { feedInput, type RadarInput } from "./schemas";
import { radarTaskInput } from "./task";
import { normalizeUrl } from "./url";

export function saveRefresh(
  db: Db,
  input: {
    briefing: { contentMd: string; citations: { title: string; url: string }[] } | null;
    items: RadarInput[];
    feedItems: RadarInput[];
    feedResults: { feedId: string; error: string | null }[];
  },
): { briefingId: string | null; added: number } {
  return db.transaction((tx) => {
    const briefingId = input.briefing ? tx.insert(briefings).values(input.briefing).returning().get().id : null;
    let added = 0;
    const merge = (list: RadarInput[], briefingRef: string | null) => {
      for (const i of list) {
        const row = tx
          .insert(radarItems)
          .values({
            title: i.title,
            url: normalizeUrl(i.url), // the unique index is the dedupe key
            sourceName: i.sourceName ?? null,
            summary: i.summary ?? null,
            category: i.category,
            publishedAt: i.publishedAt ?? null,
            feedId: i.feedId ?? null,
            briefingId: briefingRef,
          })
          .onConflictDoNothing({ target: radarItems.url })
          .returning({ id: radarItems.id })
          .get();
        if (row) added++;
      }
    };
    merge(input.items, briefingId);
    merge(input.feedItems, null);
    for (const r of input.feedResults) tx.update(rssFeeds).set({ lastError: r.error }).where(eq(rssFeeds.id, r.feedId)).run();
    return { briefingId, added };
  });
}

export function listRadar(db: Db, opts: { status?: RadarItem["status"] } = {}): RadarItem[] {
  const q = db.select().from(radarItems);
  return (opts.status ? q.where(eq(radarItems.status, opts.status)) : q).orderBy(desc(radarItems.createdAt), desc(radarItems.id)).all();
}

export function latestBriefing(db: Db): Briefing | null {
  return db.select().from(briefings).orderBy(desc(briefings.createdAt), desc(briefings.id)).get() ?? null;
}

function getItem(db: Db, id: string): RadarItem {
  const it = db.select().from(radarItems).where(eq(radarItems.id, id)).get();
  if (!it) throw new Error(`Radar item ${id} not found`);
  return it;
}

const setStatus = (db: Db, id: string, status: RadarItem["status"]) =>
  db.update(radarItems).set({ status }).where(eq(radarItems.id, id)).run();

export function saveItemAsTask(db: Db, itemId: string, today: string) {
  return db.transaction((tx) => {
    const it = getItem(tx, itemId);
    const task = createTask(tx, { ...radarTaskInput(it), scheduledFor: today });
    setStatus(tx, itemId, "saved");
    return task;
  });
}

export function makeGoalFromItem(db: Db, itemId: string) {
  return db.transaction((tx) => {
    const it = getItem(tx, itemId);
    const goal = createGoal(tx, {
      title: it.title.slice(0, 200),
      description: it.summary ? `${it.url}\n\n${it.summary}` : it.url,
      horizon: "short",
    });
    setStatus(tx, itemId, "saved");
    return goal;
  });
}

export function dismissItem(db: Db, itemId: string): void {
  getItem(db, itemId);
  setStatus(db, itemId, "dismissed");
}

export function addFeed(db: Db, input: { name: string; url: string }): RssFeed {
  return db.insert(rssFeeds).values(feedInput.parse(input)).returning().get();
}

export function setFeedEnabled(db: Db, id: string, enabled: boolean): void {
  db.update(rssFeeds).set({ enabled }).where(eq(rssFeeds.id, id)).run();
}

export function deleteFeed(db: Db, id: string): void {
  db.delete(rssFeeds).where(eq(rssFeeds.id, id)).run();
}
