import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { rssFeeds } from "@/server/db/schema";
import { runClaude } from "@/server/claude/run";
import { RADAR_SYSTEM_PROMPT, RADAR_USER_PROMPT } from "@/server/claude/prompts";
import { parseRadarReply } from "./schemas";
import { fetchFeedItems } from "./rss";
import { saveRefresh } from "./service";

export class RadarBusyError extends Error {
  constructor() {
    super("A refresh is already running");
  }
}

export type RefreshResult = { added: number; dropped: number; feedErrors: number; claudeError?: string };

let running = false; // single-user app, one process: a module flag is enough

export async function refreshRadar(
  db: Db,
  opts: { today: string; signal?: AbortSignal; run?: typeof runClaude; fetchImpl?: typeof fetch },
): Promise<RefreshResult> {
  if (running) throw new RadarBusyError();
  running = true;
  try {
    const feeds = db.select().from(rssFeeds).where(eq(rssFeeds.enabled, true)).all();
    const [reply, fetched] = await Promise.all([
      (opts.run ?? runClaude)({
        mode: "research",
        systemPrompt: RADAR_SYSTEM_PROMPT(opts.today),
        prompt: RADAR_USER_PROMPT,
        signal: opts.signal,
        timeoutMs: 300_000,
        onEvent: () => {},
      }),
      fetchFeedItems(feeds, opts.fetchImpl),
    ]);
    const parsed = reply.isError ? null : parseRadarReply(reply.text);
    const claudeError = reply.isError ? (reply.error ?? "Claude returned an error") : parsed?.error;
    const errs = new Map(fetched.errors.map((e) => [e.feedId, e.error]));
    const { added } = saveRefresh(db, {
      briefing: parsed?.briefing ?? null,
      items: parsed?.items ?? [],
      feedItems: fetched.items,
      feedResults: feeds.map((f) => ({ feedId: f.id, error: errs.get(f.id) ?? null })),
    });
    if (claudeError && !fetched.items.length) {
      const n = fetched.errors.length;
      throw new Error(n ? `${claudeError} (${n} feed${n === 1 ? "" : "s"} also failed)` : claudeError);
    }
    return { added, dropped: parsed?.dropped ?? 0, feedErrors: fetched.errors.length, ...(claudeError ? { claudeError } : {}) };
  } finally {
    running = false;
  }
}
