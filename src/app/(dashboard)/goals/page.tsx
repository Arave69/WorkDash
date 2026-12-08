import { TargetIcon } from "lucide-react";
import { navTabCls } from "@/lib/navTab";
import { PillNav } from "@/components/ui/pill-nav";
import { PageTitle } from "@/components/ui/page-title";
import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listGoals } from "@/server/goals/service";
import { listTasks } from "@/server/tasks/service";
import { todayKL } from "@/lib/dates";
import { HORIZON_LABEL, HORIZONS } from "@/lib/horizons";
import { GoalCard } from "@/components/goals/GoalCard";
import { GoalForm } from "@/components/goals/GoalForm";

export default async function GoalsPage({ searchParams }: PageProps<"/goals">) {
  const raw = (await searchParams).horizon;
  const db = getDb();
  const today = todayKL();
  const all = listGoals(db);
  const count = (h: (typeof HORIZONS)[number]) => all.filter((g) => g.horizon === h).length;
  // No tab chosen: open the first one that has goals, so the page never lands on an empty tab by default.
  const horizon = HORIZONS.find((h) => h === raw) ?? HORIZONS.find((h) => count(h) > 0) ?? "short";
  const goals = all.filter((g) => g.horizon === horizon);

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <PageTitle icon={TargetIcon}>Goals</PageTitle>
          <GoalForm defaultHorizon={horizon} today={today} />
        </div>
        <PillNav label="Horizon">
          {HORIZONS.map((h) => (
            <Link
              key={h}
              href={`/goals?horizon=${h}`}
              aria-current={horizon === h ? "page" : undefined}
              className={navTabCls(horizon === h)}
            >
              {HORIZON_LABEL[h]}
              <span className="ml-1.5 tabular-nums text-text-muted">{count(h)}</span>
            </Link>
          ))}
        </PillNav>
      </div>
      {!goals.length && <p className="hud-strip py-6 text-center text-sm text-text-muted">No {HORIZON_LABEL[horizon].toLowerCase()} goals yet.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {goals.map((g) => (
          <GoalCard key={g.id} goal={g} tasks={listTasks(db, { goalId: g.id })} today={today} />
        ))}
      </div>
    </div>
  );
}
