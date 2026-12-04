import Link from "next/link";
import { getDb } from "@/server/db/client";
import { rssFeeds } from "@/server/db/schema";
import { latestBriefing, listRadar } from "@/server/radar/service";
import { CATEGORIES } from "@/server/radar/schemas";
import { cn } from "@/lib/utils";
import { Prose } from "@/components/Prose";
import { RefreshButton } from "@/components/radar/RefreshButton";
import { RadarItemRow } from "@/components/radar/RadarItemRow";
import { FeedManager } from "@/components/radar/FeedManager";

const STATUSES = [
  { value: "new", label: "New" },
  { value: "saved", label: "Saved" },
  { value: "dismissed", label: "Dismissed" },
] as const;
const CATEGORY_LABEL: Record<(typeof CATEGORIES)[number], string> = {
  claude_model: "Claude models",
  claude_code: "Claude Code",
  mcp: "MCP",
  cloud_data_tool: "Cloud and data tools",
  other: "Other",
};

export default async function RadarPage({ searchParams }: PageProps<"/radar">) {
  const raw = (await searchParams).status;
  const status = STATUSES.find((s) => s.value === raw)?.value ?? "new";
  const db = getDb();
  const briefing = latestBriefing(db);
  const items = listRadar(db, { status });
  const feeds = db.select().from(rssFeeds).orderBy(rssFeeds.name).all();

  return (
    <div className="space-y-4">
      <div className="hud-strip flex flex-wrap items-center justify-between gap-2 p-3">
        <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Radar</h1>
        <RefreshButton />
      </div>
      {briefing && (
        <section aria-label="Latest briefing" className="space-y-2 hud-panel p-4 text-sm">
          <Prose text={briefing.contentMd} clickable />
        </section>
      )}
      <nav aria-label="Status" className="hud-strip flex gap-1 p-2">
        {STATUSES.map((s) => (
          <Link
            key={s.value}
            href={`/radar?status=${s.value}`}
            aria-current={status === s.value ? "page" : undefined}
            className={cn("rounded-md px-3 py-1.5 text-sm text-text-muted hover:bg-surface-2", status === s.value && "bg-surface-2 text-brand")}
          >
            {s.label}
          </Link>
        ))}
      </nav>
      {!items.length && <p className="hud-strip py-6 text-center text-sm text-text-muted">Nothing here yet.</p>}
      {CATEGORIES.map((c) => {
        const group = items.filter((i) => i.category === c);
        return (
          group.length > 0 && (
            <section key={c} className="space-y-2">
              <h2 className="hud-title hud-strip px-3 py-2">{CATEGORY_LABEL[c]}</h2>
              <div className="grid gap-2 xl:grid-cols-2">
                {group.map((i) => (
                  <RadarItemRow key={i.id} item={i} />
                ))}
              </div>
            </section>
          )
        );
      })}
      <FeedManager feeds={feeds} />
    </div>
  );
}
