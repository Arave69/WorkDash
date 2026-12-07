import { SunIcon } from "lucide-react";
import { fmtMin } from "@/lib/format";
import { PageTitle } from "@/components/ui/page-title";
import { cn } from "@/lib/utils";

type Stats = { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number };

/** Page header for Today: what is planned, how far along, and the time it should take. */
export function DayStrip({ done, total, completionPct, estimateMin, actualMin }: Stats) {
  const complete = total > 0 && done === total;
  const over = estimateMin > 0 && actualMin > estimateMin;
  return (
    <div className="hud-strip flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
      <PageTitle icon={SunIcon}>Today</PageTitle>
      {total === 0 ? (
        <p className="text-sm text-text-muted">Nothing planned yet. Add a task below.</p>
      ) : (
        <>
          <p className="text-sm tabular-nums">
            <span className="text-text">
              {done} of {total} done
            </span>
            {estimateMin > 0 && <span className="text-text-muted"> · {fmtMin(estimateMin)} planned</span>}
            {actualMin > 0 && <span className={over ? "text-warning" : "text-text-muted"}> · {fmtMin(actualMin)} spent</span>}
          </p>
          <div className="flex min-w-40 max-w-sm flex-1 items-center gap-3">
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
            <span className={cn("font-hud text-xs uppercase tracking-widest tabular-nums", complete ? "text-success" : "text-text-muted")}>
              {complete ? "Day complete" : `${completionPct}%`}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
