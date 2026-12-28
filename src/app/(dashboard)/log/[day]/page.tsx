import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpenIcon, CheckCircle2Icon, ListTodoIcon, TrophyIcon } from "lucide-react";
import { Advice } from "@/components/day/Advice";
import { DoneList } from "@/components/day/DoneList";
import { FinishDay } from "@/components/day/FinishDay";
import { NoteForm } from "@/components/day/NoteForm";
import { NoteList } from "@/components/day/NoteList";
import { OrphanAfterStops } from "@/components/tasks/AfterStop";
import { TaskList } from "@/components/tasks/TaskList";
import { HudPanel } from "@/components/ui/hud-panel";
import { adviceFor } from "@/lib/advice";
import { addDays, todayKL } from "@/lib/dates";
import { fmtMin, loggedSummary, longDay } from "@/lib/format";
import { adviceFacts } from "@/server/day/advice";
import { dayDone } from "@/server/day/log";
import { getMarks } from "@/server/day/marks";
import { listNotes } from "@/server/day/notes";
import { pastDay } from "@/server/day/schemas";
import { getDb } from "@/server/db/client";
import { linkOptions } from "@/server/options";
import { openForWrap } from "@/server/tasks/day";
import { runningTasks } from "@/server/tasks/service";
import { withDetails } from "@/server/tasks/view";

const NOTE_SECTIONS = [
  { kind: "learning", title: "Learned or researched", icon: BookOpenIcon },
  { kind: "result", title: "Results worth keeping", icon: TrophyIcon },
] as const;

const linkCls = "inline-flex items-center justify-center text-xs text-text-muted underline-offset-2 hover:text-brand hover:underline pointer-coarse:min-w-11";

export default async function DayPage({ params }: PageProps<"/log/[day]">) {
  const { day } = await params;
  if (!pastDay.safeParse(day).success) notFound();
  const db = getDb();
  const today = todayKL();
  const isToday = day === today;
  const options = linkOptions(db);
  const done = dayDone(db, day);
  const views = new Map(withDetails(db, done.flatMap((d) => (d.task ? [d.task] : [])), today).map((t) => [t.id, t]));
  const total = done.reduce((sum, d) => sum + d.minutes, 0);
  const running = isToday ? runningTasks(db) : [];
  const open = isToday ? withDetails(db, openForWrap(db, today), today) : [];
  const notes = listNotes(db, { from: day, to: day });
  const { wrappedAt } = getMarks(db, day);
  // Advice describes things as they are now, so it shows only on the day the wrap-up was finished.
  const advice = wrappedAt !== null && todayKL(new Date(wrappedAt)) === today ? adviceFor(adviceFacts(db, today)) : null;

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-1 p-3">
        <h1 className="text-lg font-semibold">{longDay(day)}</h1>
        <nav aria-label="Other days" className="touch-targets flex flex-wrap items-center gap-x-4">
          <Link href={`/log/${addDays(day, -1)}`} className={linkCls}>
            Day before
          </Link>
          {day < today && (
            <Link href={`/log/${addDays(day, 1)}`} className={linkCls}>
              Day after
            </Link>
          )}
          <Link href={`/log?view=week&day=${day}`} className={linkCls}>
            Week
          </Link>
          <Link href={`/log?view=month&day=${day}`} className={linkCls}>
            Month
          </Link>
        </nav>
      </div>

      <HudPanel title="Done" icon={CheckCircle2Icon} tag={total > 0 ? `${fmtMin(total)} in total` : undefined} index={1}>
        <div className="space-y-3">
          {running.map((t) => (
            <p key={t.id} className="touch-targets text-sm text-warning">
              &ldquo;{t.title}&rdquo; is still running.{" "}
              <Link href="/" className="inline-flex items-center underline underline-offset-2">
                Stop it on Today
              </Link>{" "}
              to add its time.
            </p>
          ))}
          {/* Hidden while empty, so that it leaves no gap. */}
          <div className="has-[>:empty]:hidden">
            <OrphanAfterStops visibleIds={open.map((t) => t.id)} />
          </div>
          <DoneList day={day} items={done.map(({ task, ...d }) => ({ ...d, task: task ? views.get(task.id)! : null }))} />
        </div>
      </HudPanel>

      {NOTE_SECTIONS.map(({ kind, title, icon }, i) => {
        const own = notes.filter((n) => n.kind === kind);
        return (
          <HudPanel key={kind} title={title} icon={icon} index={i + 2}>
            <div className="space-y-3">
              {own.length > 0 && <NoteList notes={own} projects={options.projects} />}
              <NoteForm day={day} kind={kind} projects={options.projects} />
            </div>
          </HudPanel>
        );
      })}

      {open.length > 0 && (
        <HudPanel title="Not finished" icon={ListTodoIcon} index={4}>
          <TaskList tasks={open} {...options} showSchedule choices />
        </HudPanel>
      )}

      <FinishDay day={day} wrapped={wrappedAt !== null}>
        {advice && <Advice advice={advice} summary={loggedSummary(done.filter((d) => d.finished).length, done.reduce((n, d) => n + d.steps.length, 0), total)} />}
      </FinishDay>
    </div>
  );
}
