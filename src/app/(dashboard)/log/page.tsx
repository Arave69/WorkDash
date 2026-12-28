import Link from "next/link";
import { NotebookPenIcon, SearchIcon } from "lucide-react";
import { RangeView } from "@/components/day/RangeView";
import { SearchResults } from "@/components/day/SearchResults";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/ui/page-title";
import { PillNav } from "@/components/ui/pill-nav";
import { todayKL } from "@/lib/dates";
import { longDay } from "@/lib/format";
import { parseLogQuery } from "@/lib/logView";
import { navTabCls, textLinkCls } from "@/lib/navTab";
import { rangeLog, searchLog } from "@/server/day/log";
import { getDb } from "@/server/db/client";
import { linkOptions } from "@/server/options";

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const today = todayKL();
  const { view, day, q, from, to, before, after } = parseLogQuery(await searchParams, today);
  const db = getDb();
  const href = (v: string, d: string) => `/log?view=${v}&day=${d}`;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <PageTitle icon={NotebookPenIcon}>Log</PageTitle>
        <PillNav label="View">
          <Link href={`/log/${day}`} className={navTabCls(false)}>
            Day
          </Link>
          {(["week", "month"] as const).map((v) => (
            <Link key={v} href={href(v, day)} aria-current={view === v ? "page" : undefined} className={navTabCls(view === v)}>
              {v === "week" ? "Week" : "Month"}
            </Link>
          ))}
        </PillNav>
        <form action="/log" method="get" role="search" className="touch-targets flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="day" value={day} />
          {/* The key empties the box when the search is cleared. */}
          <Input key={q} type="search" name="q" defaultValue={q} placeholder="Search tasks, notes and links" aria-label="Search the log" className="max-w-sm flex-1" />
          <Button type="submit" size="sm" variant="outline">
            <SearchIcon aria-hidden="true" />
            Search
          </Button>
          {q && (
            <Link href={href(view, day)} className={textLinkCls}>
              Clear
            </Link>
          )}
        </form>
        {!q && (
          <>
            <p className="text-sm text-text-muted">
              {longDay(from)} to {longDay(to)}
            </p>
            <nav aria-label="Other dates" className="touch-targets flex flex-wrap items-center gap-x-4">
              <Link href={href(view, before)} className={textLinkCls}>
                {view === "week" ? "Week before" : "Month before"}
              </Link>
              {after && (
                <Link href={href(view, after)} className={textLinkCls}>
                  {view === "week" ? "Week after" : "Month after"}
                </Link>
              )}
            </nav>
          </>
        )}
      </div>

      {q ? <SearchResults q={q} hits={searchLog(db, q)} /> : <RangeView log={rangeLog(db, from, to)} today={today} projects={linkOptions(db).projects} />}
    </div>
  );
}
