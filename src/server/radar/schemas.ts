import { z } from "zod";
import { extractJsonBlock } from "@/server/claude/protocol";
import { httpUrl } from "@/server/growth/schemas";
import { normalizeUrl } from "./url";

export const CATEGORIES = ["claude_model", "claude_code", "mcp", "cloud_data_tool", "other"] as const;

export type RadarInput = {
  title: string;
  url: string;
  sourceName?: string | null;
  summary?: string | null;
  category: (typeof CATEGORIES)[number];
  publishedAt?: string | null;
  feedId?: string | null;
};

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const itemSchema = z.object({
  title: z.string().trim().min(1).max(300),
  url: httpUrl,
  source_name: z.string().max(200).optional(),
  summary: z.string().transform((s) => s.slice(0, 1000)).optional(),
  category: z.enum(CATEGORIES),
  published_at: ymd.nullish().catch(null),
});

/** Items are validated one by one so a bad one is dropped, not the whole reply. */
export const radarBlockSchema = z.object({
  briefing_md: z.string().transform((s) => s.slice(0, 12000)),
  citations: z.array(z.unknown()),
  items: z.array(z.unknown()),
});

export function parseRadarReply(text: string): {
  briefing: { contentMd: string; citations: { title: string; url: string }[] } | null;
  items: RadarInput[];
  dropped: number;
  error?: string;
} {
  const fail = (error: string) => ({ briefing: null, items: [], dropped: 0, error });
  const { json, found, error } = extractJsonBlock(text, "radar");
  if (!found) return fail("No radar block in the reply");
  if (error) return fail(`Radar block is not valid JSON: ${error}`);
  const block = radarBlockSchema.safeParse(json);
  if (!block.success) return fail(`Radar block is malformed: ${block.error.issues[0]?.message}`);

  const citeSchema = z.object({ title: z.string(), url: httpUrl });
  const citations: { title: string; url: string }[] = [];
  for (const c of block.data.citations) {
    const p = citeSchema.safeParse(c);
    if (p.success) citations.push(p.data);
  }

  const items: RadarInput[] = [];
  let dropped = Math.max(0, block.data.items.length - 30); // cap is 30; the rest are dropped
  for (const raw of block.data.items.slice(0, 30)) {
    const p = itemSchema.safeParse(raw);
    if (!p.success) {
      dropped++;
      continue;
    }
    const d = p.data;
    items.push({
      title: d.title,
      url: normalizeUrl(d.url),
      sourceName: d.source_name ?? null,
      summary: d.summary ?? null,
      category: d.category,
      publishedAt: d.published_at ?? null,
    });
  }
  return { briefing: { contentMd: block.data.briefing_md, citations: citations.slice(0, 40) }, items, dropped };
}

export const feedInput = z.object({ name: z.string().trim().min(1).max(100), url: httpUrl });
