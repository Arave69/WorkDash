import { SunIcon } from "lucide-react";
import { PageTitle } from "@/components/ui/page-title";
import { cn } from "@/lib/utils";

type Stats = { done: number; total: number; completionPct: number };

/** Page header for Today: how far along the day's plan is. The numbers behind it are in the KPI tiles below. */
export function DayStrip({ done, total, completionPct }: Stats) {
  const complete = total > 0 && done === total;
  return (
    <div className="hud-strip flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
      <PageTitle icon={SunIcon}>Today</PageTitle>
      {total === 0 ? (
        <p className="text-sm text-text-muted">Nothing planned yet. Add a task below.</p>
      ) : (
        <div className="flex min-w-40 max-w-sm flex-1 items-center gap-3 sm:ml-auto">
          <div
            className="h-1.5 flex-1 rounded-full bg-border"
            role="progressbar"
            aria-label="Today's completion"
            aria-valuenow={completionPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            {/* scaleX, not width: the fill glides when a task is ticked off without re-laying out the strip */}
            <div
              className={cn("h-1.5 w-full origin-left rounded-full transition-transform duration-500 ease-out", complete ? "bg-success" : "bg-brand shadow-glow")}
              style={{ transform: `scaleX(${completionPct / 100})` }}
            />
          </div>
          <span className={cn("text-xs font-medium tabular-nums", complete ? "text-success" : "text-text-muted")}>
            {complete ? "Day complete" : `${completionPct}%`}
          </span>
        </div>
      )}
    </div>
  );
}
