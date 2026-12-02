import Link from "next/link";
import type { GoalWithProgress } from "@/server/goals/service";
import { dueClass } from "@/lib/due";

export function GoalSnapshot({ goals, today }: { goals: GoalWithProgress[]; today: string }) {
  return (
    <section aria-labelledby="goals-snap" className="space-y-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 id="goals-snap" className="text-sm font-medium text-text-muted">
          Goals
        </h2>
        <Link href="/goals" className="text-xs text-brand hover:underline">
          All goals
        </Link>
      </div>
      {!goals.length && <p className="text-sm text-text-muted">No active goals yet.</p>}
      <ul className="space-y-3">
        {goals.map((g) => (
          <li key={g.id} className="space-y-1">
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate">{g.title}</span>
              <span className="text-text-muted">{g.progress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-surface-2">
              <div className="h-1.5 rounded-full bg-brand" style={{ width: `${g.progress}%` }} />
            </div>
            {g.targetDate && <p className={`text-xs ${dueClass(g.targetDate, today)}`}>Target {g.targetDate}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
