import { fmtMin } from "@/lib/format";

type Stats = { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number };
type Day = { date: string; done: number; total: number };

export function EfficiencyCard({ stats, history }: { stats: Stats; history: Day[] }) {
  const over = stats.estimateMin > 0 && stats.actualMin > stats.estimateMin;
  return (
    <section aria-labelledby="eff" className="space-y-4 rounded-lg border border-border bg-surface p-4">
      <h2 id="eff" className="text-sm font-medium text-text-muted">
        Efficiency
      </h2>
      <div>
        <p className="text-2xl font-semibold">
          {stats.done}/{stats.total} <span className="text-base font-normal text-text-muted">done · {stats.completionPct}%</span>
        </p>
        <div className="mt-2 h-2 rounded-full bg-surface-2" role="progressbar" aria-valuenow={stats.completionPct} aria-valuemin={0} aria-valuemax={100} aria-label="Today's completion">
          <div className="h-2 rounded-full bg-success" style={{ width: `${stats.completionPct}%` }} />
        </div>
      </div>
      <p className="text-sm text-text-muted">
        Estimated {fmtMin(stats.estimateMin)} · Actual{" "}
        <span className={over ? "text-warning" : "text-text"}>{fmtMin(stats.actualMin)}</span>
      </p>
      <div>
        <p className="mb-2 text-xs text-text-muted">Last 7 days</p>
        <ul className="flex h-20 items-end gap-2" aria-label="Tasks done per day, last 7 days">
          {history.map((d) => {
            const pct = d.total ? (d.done / d.total) * 100 : 0;
            const label = new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "short", timeZone: "UTC" });
            return (
              <li key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${d.done}/${d.total}`}>
                <div className="flex h-14 w-full items-end rounded-sm bg-surface-2">
                  <div className="w-full rounded-sm bg-brand/70" style={{ height: `${pct}%` }} />
                </div>
                <span className="text-[10px] text-text-muted">{label}</span>
                <span className="sr-only">
                  {d.done} of {d.total} done
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
