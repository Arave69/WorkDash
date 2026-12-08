import Link from "next/link";
import { TargetIcon } from "lucide-react";
import type { GoalWithProgress } from "@/server/goals/service";
import { dueClass } from "@/lib/due";
import { HudPanel } from "@/components/ui/hud-panel";
import { Ring } from "./Ring";

export function GoalRings({ goals, today, index, className }: { goals: GoalWithProgress[]; today: string; index?: number; className?: string }) {
  return (
    <HudPanel
      title="Goals"
      icon={TargetIcon}
      index={index}
      className={className}
      action={
        <Link href="/goals" className="text-xs text-brand hover:underline">
          All goals
        </Link>
      }
    >
      {!goals.length && <p className="text-sm text-text-muted">No active goals yet.</p>}
      {goals.length > 0 && (
      <ul className="space-y-3">
        {goals.map((g) => (
          <li key={g.id} className="flex items-center gap-3">
            <Ring pct={g.progress} size={48} stroke={5} label={`${g.title} progress`} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2 text-sm">
                <Link href={`/goals?horizon=${g.horizon}`} className="truncate hover:text-brand hover:underline">
                  {g.title}
                </Link>
                <span className="text-text-muted tabular-nums">{g.progress}%</span>
              </div>
              {g.targetDate && <p className={`text-xs ${dueClass(g.targetDate, today)}`}>Target {g.targetDate}</p>}
            </div>
          </li>
        ))}
      </ul>
      )}
    </HudPanel>
  );
}
