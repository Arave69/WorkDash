import { CalendarClockIcon, CircleCheckIcon, ListTodoIcon, TimerIcon } from "lucide-react";
import { fmtMin } from "@/lib/format";
import { HudPanel } from "@/components/ui/hud-panel";
import { CountUp } from "@/components/today/CountUp";
import { cn } from "@/lib/utils";

type Stats = { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number };

/** The day in four numbers. Overdue turns danger-tinted (icon and border) only when something is past due. */
export function KpiTiles({ stats, overdue, index = 0 }: { stats: Stats; overdue: number; index?: number }) {
  const { done, total, completionPct, estimateMin, actualMin } = stats;
  const over = estimateMin > 0 && actualMin > estimateMin;
  const tiles = [
    { label: "Done today", icon: CircleCheckIcon, value: done, sub: total ? `${completionPct}% of today's plan` : "Nothing planned yet" },
    { label: "Planned", icon: ListTodoIcon, value: total, sub: estimateMin ? `${fmtMin(estimateMin)} estimated` : "No time estimates yet" },
    {
      label: "Time spent",
      icon: TimerIcon,
      value: actualMin,
      format: "min" as const,
      sub: over ? `${fmtMin(actualMin - estimateMin)} over the ${fmtMin(estimateMin)} plan` : estimateMin ? `of ${fmtMin(estimateMin)} planned` : "Logged on today's tasks",
      warn: over,
    },
    { label: "Overdue", icon: CalendarClockIcon, value: overdue, sub: overdue ? "Past their due date" : "Nothing past due", danger: overdue > 0 },
  ];
  return (
    <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
      {tiles.map((t, i) => (
        <HudPanel
          key={t.label}
          title={t.label}
          icon={t.icon}
          index={index + i}
          className={cn("hud-lift min-w-0", t.danger && "border-danger/40 [&_.hud-title_svg]:text-danger")}
        >
          <p className="text-3xl font-semibold tracking-tight text-heading tabular-nums">
            <CountUp value={t.value} format={t.format} />
          </p>
          <p className={cn("mt-1 text-xs", t.warn ? "text-warning" : "text-text-muted")}>{t.sub}</p>
        </HudPanel>
      ))}
    </div>
  );
}
