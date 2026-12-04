import { getDb } from "@/server/db/client";
import { completionHistory, dailyStats, listTasksForDay } from "@/server/tasks/service";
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
import { CoreRing } from "@/components/today/CoreRing";
import { EfficiencyPanel } from "@/components/today/EfficiencyPanel";
import { GoalRings } from "@/components/today/GoalRings";
import { RadarPanel } from "@/components/today/RadarPanel";
import { LabPanel } from "@/components/today/LabPanel";
import { GrowthPanel } from "@/components/today/GrowthPanel";

export default function TodayPage() {
  const db = getDb();
  const today = todayKL();
  const { goals, planItems } = linkOptions(db);
  const stats = dailyStats(db, today);
  const growth = growthCounts(listPlanItems(db));
  const dateLabel = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-4">
      <div className="hud-strip flex flex-wrap items-baseline gap-x-4 gap-y-1 p-3">
        <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Today</h1>
        <p className="text-sm text-text">{dateLabel}</p>
      </div>
      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @xl:[grid-template-areas:'core_core'_'eff_goals'_'tasks_tasks'_'radar_radar'_'lab_growth'] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] @5xl:[grid-template-areas:'eff_core_goals'_'tasks_tasks_radar'_'lab_growth_radar']">
          <CoreRing {...stats} index={0} className="min-w-0 @xl:[grid-area:core]" />
          <EfficiencyPanel stats={stats} history={completionHistory(db, today)} index={1} className="min-w-0 @xl:[grid-area:eff]" />
          <GoalRings goals={listGoals(db, { status: "active" }).slice(0, 3)} today={today} index={2} className="min-w-0 @xl:[grid-area:goals]" />
          <HudPanel title="Today's tasks" index={3} className="min-w-0 @xl:[grid-area:tasks]">
            <div className="space-y-4">
              <QuickAdd scheduleToday />
              <TaskList tasks={listTasksForDay(db, today)} goals={goals} planItems={planItems} empty="Nothing planned yet. Add your first task above." />
            </div>
          </HudPanel>
          <RadarPanel items={listRadar(db, { status: "new" })} briefingAt={latestBriefing(db)?.createdAt ?? null} index={4} className="min-w-0 @xl:[grid-area:radar]" />
          <LabPanel counts={labCounts(listLabs(db))} index={5} className="min-w-0 @xl:[grid-area:lab]" />
          <GrowthPanel inProgress={growth.inProgress} certsDone={growth.certsDone} bullets={countBullets(db)} index={6} className="min-w-0 @xl:[grid-area:growth]" />
        </div>
      </div>
    </div>
  );
}
