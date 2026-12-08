import { ChartColumnIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";
import { cn } from "@/lib/utils";

type Day = { date: string; done: number; total: number };

/** Done share per day, oldest first; the last day is today and is the one called out. */
export function HistoryPanel({ history, index, className }: { history: Day[]; index?: number; className?: string }) {
  const last = history.length - 1;
  return (
    <HudPanel title="Last 7 days" icon={ChartColumnIcon} index={index} className={className}>
      <ul className="flex h-36 items-end gap-2 pt-8" aria-label="Tasks done per day, last 7 days">
        {history.map((d, i) => {
          const pct = d.total ? (d.done / d.total) * 100 : 0;
          const isToday = i === last;
          const day = isToday ? "Today" : new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "short", timeZone: "UTC" });
          return (
            // Focusable so keyboard users get the same value bubble a pointer gets on hover.
            <li key={d.date} tabIndex={0} aria-label={`${day}: ${d.done} of ${d.total} done`} className="group flex h-full flex-1 flex-col items-center gap-1.5">
              <div className="relative flex w-full flex-1 items-end rounded-md bg-surface-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 rounded-md border bg-overlay px-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-opacity duration-200",
                    isToday ? "border-brand text-brand" : "border-border-strong text-text opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                  )}
                  style={{ bottom: `calc(${pct}% + 6px)` }}
                >
                  {d.done}/{d.total}
                </span>
                <div
                  className={cn("animate-grow w-full rounded-md transition-colors", isToday ? "bg-brand shadow-glow" : "bg-brand/35 group-hover:bg-brand/55")}
                  // A day with tasks but none done keeps a sliver, so it reads as "0", not "no data".
                  style={{ height: `${d.total ? Math.max(pct, 4) : 0}%`, animationDelay: `${i * 80}ms` }}
                />
              </div>
              <span aria-hidden="true" className={cn("text-xs", isToday ? "text-brand" : "text-text-muted")}>
                {day}
              </span>
            </li>
          );
        })}
      </ul>
    </HudPanel>
  );
}
