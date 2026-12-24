import { ChartLineIcon, ChevronRightIcon, ListChecksIcon } from "lucide-react";
import { getDb } from "@/server/db/client";
import { dayHistory, dayStats, shownToday } from "@/server/tasks/day";
import { countOverdue, listUnfinishedBefore } from "@/server/tasks/service";
import { withDetails } from "@/server/tasks/view";
import { linkOptions } from "@/server/options";
import { listGoals } from "@/server/goals/service";
import { latestBriefing, listRadar } from "@/server/radar/service";
import { listLabs } from "@/server/lab/service";
import { listPlanItems } from "@/server/growth/service";
import { countBullets } from "@/server/resume/service";
import { growthCounts, labCounts } from "@/server/today/stats";
import { todayKL } from "@/lib/dates";
import { HudPanel } from "@/components/ui/hud-panel";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { OrphanAfterStops } from "@/components/tasks/AfterStop";
import { TaskList } from "@/components/tasks/TaskList";
import { DayStrip } from "@/components/today/DayStrip";
import { ReminderSettings } from "@/components/today/ReminderSettings";
import { KpiTiles } from "@/components/today/KpiTiles";
import { TrendChart } from "@/components/today/TrendChart";
import { GoalRings } from "@/components/today/GoalRings";
import { HistoryPanel } from "@/components/today/HistoryPanel";
import { RadarPanel } from "@/components/today/RadarPanel";
import { PracticePanel } from "@/components/today/PracticePanel";

export default function TodayPage() {
  const db = getDb();
  const now = new Date();
  const today = todayKL(now);
  const { goals, planItems, projects } = linkOptions(db);
  const stats = dayStats(db, today, now.getTime());
  const shown = shownToday(db, today);
  const shownIds = new Set(shown.map((t) => t.id));
  const earlier = listUnfinishedBefore(db, today).filter((t) => !shownIds.has(t.id));
  const history = dayHistory(db, today, 30);
  const earlierOpen = earlier.length <= 5;
  const visibleIds = [...shown, ...(earlierOpen ? earlier : [])].map((t) => t.id);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <DayStrip total={stats.total} completionPct={stats.completionPct} />
        <ReminderSettings />
      </div>
      <div className="@container">
        {/* Bento: KPIs across the top, the day's plan as the big tile, supporting cards around it.
            Dense flow lets a narrow card fill the gap a wide one leaves on two columns. */}
        <div className="grid gap-4 @xl:grid-flow-row-dense @xl:grid-cols-2 @4xl:grid-cols-3">
          <div className="col-span-full">
            <KpiTiles stats={stats} overdue={countOverdue(db, today)} />
          </div>
          <HudPanel title="Today's tasks" icon={ListChecksIcon} index={4} className="min-w-0 @xl:col-span-2 @4xl:row-span-3">
            <div className="space-y-4">
              <QuickAdd scheduleToday />
              <OrphanAfterStops visibleIds={visibleIds} />
              <TaskList tasks={withDetails(db, shown, today)} goals={goals} planItems={planItems} projects={projects} empty="Nothing planned yet. Add your first task above." />
              {earlier.length > 0 && (
                <details open={earlierOpen} className="hud-details group border-t border-border pt-4">
                  <summary className="mb-3 flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-warning">
                    <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
                    Unfinished from earlier days · {earlier.length}
                  </summary>
                  <TaskList tasks={withDetails(db, earlier, today)} goals={goals} planItems={planItems} projects={projects} showSchedule />
                </details>
              )}
            </div>
          </HudPanel>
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
