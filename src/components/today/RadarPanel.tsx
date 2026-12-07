import Link from "next/link";
import { RadarIcon } from "lucide-react";
import type { RadarItem } from "@/server/db/schema";
import { HudPanel } from "@/components/ui/hud-panel";

export function RadarPanel({ items, briefingAt, index, className }: { items: RadarItem[]; briefingAt: number | null; index?: number; className?: string }) {
  const when = briefingAt
    ? new Date(briefingAt).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" })
    : null;
  return (
    <HudPanel
      title="Radar"
      icon={RadarIcon}
      tag={`${items.length} NEW`}
      index={index}
      className={className}
      action={
        <Link href="/radar" className="text-xs text-brand hover:underline">
          Open radar
        </Link>
      }
    >
      <p className="mb-3 text-xs text-text-muted">{when ? `Last briefing ${when}` : "No briefing yet"}</p>
      {!items.length && <p className="text-sm text-text-muted">No new items. Refresh on Radar.</p>}
      <ul className="space-y-2">
        {items.slice(0, 3).map((i) => (
          <li key={i.id} className="min-w-0">
            <a href={i.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm hover:text-brand hover:underline">
              {i.title}
            </a>
            {i.sourceName && <p className="truncate text-xs text-text-muted">{i.sourceName}</p>}
          </li>
        ))}
      </ul>
    </HudPanel>
  );
}
