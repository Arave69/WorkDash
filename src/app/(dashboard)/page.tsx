import { ChevronRightIcon, ListChecksIcon } from "lucide-react";
import { getDb } from "@/server/db/client";
import { completionHistory, dailyStats, listTasksForDay, listUnfinishedBefore } from "@/server/tasks/service";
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
import { TaskList } from "@/components/tasks/TaskList";
import { DayStrip } from "@/components/today/DayStrip";
import { GoalRings } from "@/components/today/GoalRings";
import { HistoryPanel } from "@/components/today/HistoryPanel";
import { RadarPanel } from "@/components/today/RadarPanel";
import { PracticePanel } from "@/components/today/PracticePanel";

export default function TodayPage() {
  const db = getDb();
  const today = todayKL();
  const { goals, planItems } = linkOptions(db);
  const stats = dailyStats(db, today);
  const earlier = listUnfinishedBefore(db, today);

  return (
    <div className="space-y-4">
      <DayStrip {...stats} />
      <div className="@container">
        {/* The day's plan leads; everything else is a supporting column (stacked below it on narrow screens). */}
        <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] @4xl:items-start">
          <HudPanel title="Today's tasks" icon={ListChecksIcon} index={0} className="min-w-0">
            <div className="space-y-4">
              <QuickAdd scheduleToday />
              <TaskList tasks={listTasksForDay(db, today)} goals={goals} planItems={planItems} empty="Nothing planned yet. Add your first task above." />
              {earlier.length > 0 && (
                <details open={earlier.length <= 5} className="hud-details group border-t border-border pt-4">
                  <summary className="mb-3 flex cursor-pointer list-none items-center gap-2 font-hud text-xs uppercase tracking-widest text-warning">
                    <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
                    Unfinished from earlier days · {earlier.length}
                  </summary>
                  <TaskList tasks={earlier} goals={goals} planItems={planItems} showSchedule />
                </details>
              )}
            </div>
          </HudPanel>
          <div className="grid min-w-0 gap-4 @xl:grid-cols-2 @4xl:grid-cols-1">
            <GoalRings goals={listGoals(db, { status: "active" }).slice(0, 3)} today={today} index={1} className="hud-lift min-w-0" />
            <HistoryPanel history={completionHistory(db, today)} index={2} className="hud-lift min-w-0" />
            <RadarPanel items={listRadar(db, { status: "new" })} briefingAt={latestBriefing(db)?.createdAt ?? null} index={3} className="hud-lift min-w-0" />
            <PracticePanel lab={labCounts(listLabs(db))} growth={growthCounts(listPlanItems(db))} bullets={countBullets(db)} index={4} className="hud-lift min-w-0" />
          </div>
        </div>
      </div>
    </div>
  );
}
