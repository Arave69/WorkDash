import Parser from "rss-parser";
import type { RssFeed } from "@/server/db/schema";
import { addDays, todayKL } from "@/lib/dates";
import type { RadarInput } from "./schemas";
import { normalizeUrl } from "./url";

const MAX_BYTES = 2 * 1024 * 1024;
const parser = new Parser();

/** Reads the body as a stream and aborts past the cap; Content-Length alone can lie. */
async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("Feed is larger than 2 MB");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function fetchOne(feed: RssFeed, fetchImpl: typeof fetch, cutoff: string): Promise<RadarInput[]> {
  const res = await fetchImpl(feed.url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const parsed = await parser.parseString(await readCapped(res));

  const out: RadarInput[] = [];
  for (const it of parsed.items) {
    if (!it.title || !it.link) continue;
    let url: string;
    try {
      if (!/^https?:\/\//i.test(it.link)) continue;
      url = normalizeUrl(it.link);
    } catch {
      continue;
    }
    const t = Date.parse(it.isoDate ?? it.pubDate ?? "");
    const publishedAt = Number.isNaN(t) ? null : todayKL(new Date(t)); // KL calendar date, YYYY-MM-DD
    if (publishedAt && publishedAt < cutoff) continue;
    out.push({
      title: it.title.trim().slice(0, 300),
      url,
      sourceName: feed.name,
      summary: it.contentSnippet?.trim().slice(0, 1000) || null,
      category: "other",
      publishedAt,
      feedId: feed.id,
    });
  }
  // Newest first, undated last; then the 20 newest.
  out.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return out.slice(0, 20);
}

/** Pure: no DB. One failing feed becomes an entry in `errors`, never a throw. */
export async function fetchFeedItems(
  feeds: RssFeed[],
  fetchImpl: typeof fetch = fetch,
): Promise<{ items: RadarInput[]; errors: { feedId: string; error: string }[] }> {
  const cutoff = addDays(todayKL(), -14);
  const items: RadarInput[] = [];
  const errors: { feedId: string; error: string }[] = [];
  await Promise.all(
    feeds.map(async (f) => {
      try {
        items.push(...(await fetchOne(f, fetchImpl, cutoff)));
      } catch (e) {
        errors.push({ feedId: f.id, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  );
  return { items, errors };
}
