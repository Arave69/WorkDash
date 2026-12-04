import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listGoals } from "@/server/goals/service";
import { listTasks } from "@/server/tasks/service";
import { todayKL } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { GoalCard } from "@/components/goals/GoalCard";
import { GoalForm } from "@/components/goals/GoalForm";

export default async function GoalsPage({ searchParams }: PageProps<"/goals">) {
  const horizon = (await searchParams).horizon === "long" ? "long" : "short";
  const db = getDb();
  const today = todayKL();
  const goals = listGoals(db, { horizon });

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Goals</h1>
          <GoalForm defaultHorizon={horizon} />
        </div>
        <nav aria-label="Horizon" className="flex gap-1">
          {(["short", "long"] as const).map((h) => (
            <Link
              key={h}
              href={`/goals?horizon=${h}`}
              aria-current={horizon === h ? "page" : undefined}
              className={cn("rounded-md px-3 py-1.5 text-sm text-text-muted hover:bg-surface-2", horizon === h && "bg-surface-2 text-brand")}
            >
              {h === "short" ? "Short-term" : "Long-term"}
            </Link>
          ))}
        </nav>
      </div>
      {!goals.length && <p className="hud-strip py-6 text-center text-sm text-text-muted">No {horizon}-term goals yet.</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        {goals.map((g) => (
          <GoalCard key={g.id} goal={g} tasks={listTasks(db, { goalId: g.id })} today={today} />
        ))}
      </div>
    </div>
  );
}
