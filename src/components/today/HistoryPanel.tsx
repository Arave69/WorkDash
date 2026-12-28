import { ChartColumnIcon } from "lucide-react";
import { HudPanel } from "@/components/ui/hud-panel";
import { cn } from "@/lib/utils";

type Day = { date: string; done: number; total: number };

/** Tasks finished per day, scaled to the busiest day, oldest first; the last day is today and is the one called out. */
export function HistoryPanel({ history, index, className }: { history: Day[]; index?: number; className?: string }) {
  const last = history.length - 1;
  const busiest = Math.max(1, ...history.map((d) => d.done));
  return (
    <HudPanel title="Last 7 days" icon={ChartColumnIcon} index={index} className={className}>
      <ul className="flex h-36 items-end gap-2 pt-8" aria-label="Tasks done per day, last 7 days">
        {history.map((d, i) => {
          const pct = (d.done / busiest) * 100;
          const text = `${d.done} done · ${d.total} planned`;
          const isToday = i === last;
          const day = isToday ? "Today" : new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "short", timeZone: "UTC" });
          return (
            // Focusable so keyboard users get the same value bubble a pointer gets on hover.
            <li key={d.date} tabIndex={0} aria-label={`${day}: ${text}`} className="group flex h-full flex-1 flex-col items-center gap-1.5">
              <div className="relative flex w-full flex-1 items-end rounded-md bg-surface-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute z-10 rounded-md border bg-overlay px-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-opacity duration-200",
                    isToday ? "border-brand text-brand" : "border-border-strong text-text opacity-0 group-hover:z-20 group-hover:opacity-100 group-focus-visible:z-20 group-focus-visible:opacity-100",
                    // Wider than a bar, so it opens towards the middle of the panel.
                    i > last / 2 ? "right-0" : "left-0",
                  )}
                  style={{ bottom: `calc(${pct}% + 6px)` }}
                >
                  {isToday ? (
                    // The full text is wider than a bar and would cover its neighbours.
                    <>
                      <span className="group-hover:hidden group-focus-visible:hidden">{d.done}</span>
                      <span className="hidden group-hover:inline group-focus-visible:inline">{text}</span>
                    </>
                  ) : (
                    text
                  )}
                </span>
                <div
                  className={cn("animate-grow w-full rounded-md transition-colors", isToday ? "bg-brand shadow-glow" : "bg-brand/35 group-hover:bg-brand/55")}
                  // A day with planned tasks but none done keeps a sliver, so it reads as "0", not "no data".
                  style={{ height: `${d.done || d.total ? Math.max(pct, 4) : 0}%`, animationDelay: `${i * 80}ms` }}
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
