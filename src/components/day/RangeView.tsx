import Link from "next/link";
import { BookOpenIcon, CalendarDaysIcon, CheckCircle2Icon, ClockIcon, ListTodoIcon, TrophyIcon } from "lucide-react";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { HudPanel } from "@/components/ui/hud-panel";
import { fmtMin, longDay } from "@/lib/format";
import type { RangeLog } from "@/server/day/log";
import { NoteList } from "./NoteList";

const rowCls = "block rounded-md border border-border p-2 transition-colors hover:border-border-strong hover:bg-surface-2";

const count = (n: number, word: string) => n > 0 && `${n} ${word}${n === 1 ? "" : "s"}`;

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-text-muted">{children}</p>;
}

/** Finished tasks or steps, each linking to the day it was done. */
function DayLinks({ items, empty }: { items: { key: string; text: string; detail?: string; day: string }[]; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="touch-targets space-y-2">
      {items.map((i) => (
        <li key={i.key}>
          <Link href={`/log/${i.day}`} className={rowCls}>
            <span className="block break-words text-sm">{i.text}</span>
            <span className="block break-words text-xs text-text-muted">{[i.detail, longDay(i.day)].filter(Boolean).join(" · ")}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RangeView({ log, today, projects }: { log: RangeLog; today: string; projects: Option[] }) {
  const most = Math.max(...log.projects.map((p) => p.minutes));
  return (
    <>
      <HudPanel title="Hours per project" icon={ClockIcon} tag={`${fmtMin(log.totalMin)} in total`} index={1}>
        {log.projects.length ? (
          <ul className="space-y-2">
            {log.projects.map((p) => (
              <li key={JSON.stringify([p.id, p.name])} className="space-y-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-0 break-words">{p.name ?? "No project"}</span>
                  {p.personal && <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-muted">Personal</span>}
                </p>
                <div className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <span className="block h-full bg-brand" style={{ width: `${(p.minutes / most) * 100}%` }} />
                  </span>
                  <span className="w-16 text-right text-xs tabular-nums text-text-muted">{fmtMin(p.minutes)}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No time was logged.</Empty>
        )}
      </HudPanel>

      <HudPanel title="Days" icon={CalendarDaysIcon} index={2}>
        <ul className="touch-targets space-y-2">
          {log.days
            .filter((d) => d.day <= today)
            .map((d) => {
              const parts = [d.minutes > 0 && `${fmtMin(d.minutes)} logged`, d.finished > 0 && `${d.finished} finished`, count(d.notes, "note"), d.wrapped && "wrapped up"];
              return (
                <li key={d.day}>
                  <Link href={`/log/${d.day}`} className={rowCls}>
                    <span className="block text-sm">{longDay(d.day)}</span>
                    <span className="block text-xs tabular-nums text-text-muted">{parts.filter(Boolean).join(" · ") || "Nothing logged"}</span>
                  </Link>
                </li>
              );
            })}
        </ul>
      </HudPanel>

      <HudPanel title="Learned or researched" icon={BookOpenIcon} index={3}>
        {log.learnings.length ? <NoteList notes={log.learnings} projects={projects} showDay /> : <Empty>No learnings.</Empty>}
      </HudPanel>

      <HudPanel title="Results worth keeping" icon={TrophyIcon} index={4}>
        {log.results.length ? <NoteList notes={log.results} projects={projects} showDay /> : <Empty>No results.</Empty>}
      </HudPanel>

      <HudPanel title="Finished tasks" icon={CheckCircle2Icon} index={5}>
        <DayLinks empty="No finished tasks." items={log.finished.map((t) => ({ key: t.id, text: t.title, day: t.day }))} />
      </HudPanel>

      <HudPanel title="Steps done" icon={ListTodoIcon} index={6}>
        <DayLinks empty="No steps done." items={log.steps.map((s, i) => ({ key: String(i), text: s.text, detail: s.title, day: s.day }))} />
      </HudPanel>
    </>
  );
}
