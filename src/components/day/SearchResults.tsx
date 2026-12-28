import Link from "next/link";
import { SearchIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";
import { longDay } from "@/lib/format";
import { SEARCH_LIMIT, type Hit } from "@/server/day/log";
import { NoteLink } from "./NoteLink";

const KIND = { task: "Task", learning: "Learning", result: "Result" } as const;

export function SearchResults({ q, hits }: { q: string; hits: Hit[] }) {
  return (
    <HudPanel title="Search results" icon={SearchIcon} tag={hits.length} index={1}>
      {hits.length === SEARCH_LIMIT && (
        <p className="mb-2 text-sm text-text-muted">Showing {SEARCH_LIMIT} results, the most there can be. There may be more: search for something longer.</p>
      )}
      {hits.length ? (
        <ul className="touch-targets space-y-2">
          {hits.map((h, i) => (
            <li key={i} className="rounded-md border border-border p-2">
              {/* Only a task can be without a day. */}
              <Link href={h.day ? `/log/${h.day}` : "/tasks"} className="block rounded-sm underline-offset-2 hover:text-brand hover:underline">
                <span className="block whitespace-pre-wrap break-words text-sm">{h.text}</span>
                <span className="block text-xs text-text-muted">
                  {KIND[h.kind]} · {h.day ? longDay(h.day) : "no day"}
                </span>
              </Link>
              {h.url && <NoteLink url={h.url} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="break-words text-sm text-text-muted">Nothing matches &ldquo;{q}&rdquo;.</p>
      )}
    </HudPanel>
  );
}
