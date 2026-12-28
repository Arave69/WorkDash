import Link from "next/link";
import { ChartLineIcon, ListChecksIcon, BookCheckIcon } from "lucide-react";
import { getDb } from "@/server/db/client";
import { getMarks } from "@/server/day/marks";
import { dayHistory, dayStats, todayLists } from "@/server/tasks/day";
import { countOverdue } from "@/server/tasks/service";
import { withDetails } from "@/server/tasks/view";
import { linkOptions } from "@/server/options";
import { listGoals } from "@/server/goals/service";
import { latestBriefing, listRadar } from "@/server/radar/service";
import { listLabs } from "@/server/lab/service";
import { listPlanItems } from "@/server/growth/service";
import { countBullets } from "@/server/resume/service";
import { growthCounts, labCounts } from "@/server/today/stats";
import { todayKL } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { HudPanel } from "@/components/ui/hud-panel";
import { NoteButton } from "@/components/day/NoteDialog";
import { PlanPanel } from "@/components/day/PlanPanel";
import { PlanLink } from "@/components/day/StartDayButton";
import { TodayTasks } from "@/components/today/TodayTasks";
import { DayStrip } from "@/components/today/DayStrip";
import { ReminderSettings } from "@/components/today/ReminderSettings";
import { KpiTiles } from "@/components/today/KpiTiles";
import { TrendChart } from "@/components/today/TrendChart";
import { GoalRings } from "@/components/today/GoalRings";
import { HistoryPanel } from "@/components/today/HistoryPanel";
import { RadarPanel } from "@/components/today/RadarPanel";
import { PracticePanel } from "@/components/today/PracticePanel";

export default async function TodayPage({ searchParams }: PageProps<"/">) {
  const db = getDb();
  const now = new Date();
  const today = todayKL(now);
  const { goals, planItems, projects } = linkOptions(db);
  const stats = dayStats(db, today, now.getTime());
  const { plannedAt, wrappedAt } = getMarks(db, today);
  // A day wrapped without a plan is over, so the plan is not asked for any more.
  const planning = (plannedAt === null && wrappedAt === null) || (await searchParams).plan === "1";
  const { shown, earlier, dueSoon } = todayLists(db, today);
  const history = dayHistory(db, today, 30);
  const earlierOpen = earlier.length <= 5;
  // Every task row on the page: the plan shows all three lists open.
  const visibleIds = [...shown, ...(planning || earlierOpen ? earlier : []), ...(planning ? dueSoon : [])].map((t) => t.id);
  const options = { goals, planItems, projects };
  const todayTasks = (
    <TodayTasks
      tasks={withDetails(db, shown, today)}
      earlier={planning ? undefined : withDetails(db, earlier, today)}
      earlierOpen={earlierOpen}
      visibleIds={visibleIds}
      {...options}
    />
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <DayStrip total={stats.total} completionPct={stats.completionPct} />
        <ReminderSettings />
        <div className="hud-strip touch-targets flex shrink-0 items-center px-2">
          <Button asChild size="sm" variant="ghost" className="pointer-coarse:min-w-11">
            <Link href={`/log/${today}`}>
              <BookCheckIcon aria-hidden="true" />
              <span className="max-sm:sr-only">Wrap up</span>
            </Link>
          </Button>
        </div>
        <NoteButton day={today} projects={projects} />
      </div>
      {planning && (
        <PlanPanel day={today} estimateMin={stats.estimateMin} earlier={withDetails(db, earlier, today)} dueSoon={withDetails(db, dueSoon, today)} {...options}>
          {todayTasks}
        </PlanPanel>
      )}
      <div className="@container">
        {/* Bento: KPIs across the top, the day's plan as the big tile, supporting cards around it.
            Dense flow lets a narrow card fill the gap a wide one leaves on two columns. */}
        <div className="grid gap-4 @xl:grid-flow-row-dense @xl:grid-cols-2 @4xl:grid-cols-3">
          <div className="col-span-full">
            <KpiTiles stats={stats} overdue={countOverdue(db, today)} />
          </div>
          {!planning && (
            <HudPanel title="Today's tasks" icon={ListChecksIcon} action={<PlanLink />} index={4} className="min-w-0 @xl:col-span-2 @4xl:row-span-3">
              {todayTasks}
            </HudPanel>
          )}
          <GoalRings goals={listGoals(db, { status: "active" }).slice(0, 3)} today={today} index={5} className="hud-lift min-w-0" />
          <HistoryPanel history={history.slice(-7)} index={6} className="hud-lift min-w-0" />
          <RadarPanel items={listRadar(db, { status: "new" })} briefingAt={latestBriefing(db)?.createdAt ?? null} index={7} className="hud-lift min-w-0" />
          <HudPanel title="Done per day" icon={ChartLineIcon} tag="30 days" index={8} className="min-w-0 @xl:col-span-2">
            <TrendChart days={history} />
          </HudPanel>
          <PracticePanel lab={labCounts(listLabs(db))} growth={growthCounts(listPlanItems(db))} bullets={countBullets(db)} index={9} className="hud-lift min-w-0" />
        </div>
      </div>
    </div>
  );
}
