import { HudPanel } from "@/components/ui/hud-panel";

type Day = { date: string; done: number; total: number };

export function HistoryPanel({ history, index, className }: { history: Day[]; index?: number; className?: string }) {
  return (
    <HudPanel title="Last 7 days" index={index} className={className}>
      <ul className="flex h-20 items-end gap-2" aria-label="Tasks done per day, last 7 days">
        {history.map((d, i) => {
          const pct = d.total ? (d.done / d.total) * 100 : 0;
          const label = new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "short", timeZone: "UTC" });
          return (
            <li key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${d.done}/${d.total}`}>
              <div className="flex h-14 w-full items-end rounded-sm bg-surface-2">
                <div
                  className="animate-grow w-full rounded-sm bg-gradient-to-t from-brand/25 to-brand/80"
                  style={{ height: `${pct}%`, animationDelay: `${i * 80}ms` }}
                />
              </div>
              <span className="text-xs text-text-muted">{label}</span>
              <span className="sr-only">
                {d.done} of {d.total} done
              </span>
            </li>
          );
        })}
      </ul>
    </HudPanel>
  );
}
