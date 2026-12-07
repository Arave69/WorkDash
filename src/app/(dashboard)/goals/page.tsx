import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listGoals } from "@/server/goals/service";
import { listTasks } from "@/server/tasks/service";
import { todayKL } from "@/lib/dates";
import { cn } from "@/lib/utils";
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
          <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Goals</h1>
          <GoalForm defaultHorizon={horizon} today={today} />
        </div>
        <nav aria-label="Horizon" className="flex flex-wrap gap-1">
          {HORIZONS.map((h) => (
            <Link
              key={h}
              href={`/goals?horizon=${h}`}
              aria-current={horizon === h ? "page" : undefined}
              className={cn("relative rounded-md px-3 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text after:absolute after:inset-x-3 after:bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-300", horizon === h && "bg-surface-2 text-brand after:scale-x-100 hover:text-brand")}
            >
              {HORIZON_LABEL[h]}
              <span className="ml-1.5 tabular-nums text-text-muted">{count(h)}</span>
            </Link>
          ))}
        </nav>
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
