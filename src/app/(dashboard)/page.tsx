import { getDb } from "@/server/db/client";
import { completionHistory, dailyStats, listTasksForDay } from "@/server/tasks/service";
import { linkOptions } from "@/server/options";
import { todayKL } from "@/lib/dates";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { TaskList } from "@/components/tasks/TaskList";
import { EfficiencyCard } from "@/components/tasks/EfficiencyCard";

export default function TodayPage() {
  const db = getDb();
  const today = todayKL();
  const { goals, planItems } = linkOptions(db);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section aria-labelledby="today" className="space-y-4">
        <h1 id="today" className="text-xl font-semibold">
          Today&apos;s tasks
        </h1>
        <QuickAdd scheduleToday />
        <TaskList tasks={listTasksForDay(db, today)} goals={goals} planItems={planItems} empty="Nothing planned yet. Add your first task above." />
      </section>
      <aside className="space-y-6">
        <EfficiencyCard stats={dailyStats(db, today)} history={completionHistory(db, today)} />
        {/* GoalSnapshot mounts here (Task 8). */}
      </aside>
    </div>
  );
}
