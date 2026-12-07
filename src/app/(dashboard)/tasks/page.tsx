import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listTasks, type TaskStatus } from "@/server/tasks/service";
import { linkOptions } from "@/server/options";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { EmailImportDialog } from "@/components/tasks/EmailImportDialog";
import { TaskList } from "@/components/tasks/TaskList";
import { cn } from "@/lib/utils";
import { monthRange, todayKL, weekRange } from "@/lib/dates";

const FILTERS: { key: TaskStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "todo", label: "To do" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
];

const PERIODS = [
  { key: "any", label: "Any time" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
] as const;
type Period = (typeof PERIODS)[number]["key"];

function href(status: string | undefined, period: Period) {
  const q = new URLSearchParams();
  if (status) q.set("status", status);
  if (period !== "any") q.set("period", period);
  const s = q.toString();
  return s ? `/tasks?${s}` : "/tasks";
}

// The active filter's underline grows in from the left when the selection changes.
const linkCls = (active: boolean) =>
  cn(
    "relative rounded-md px-3 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text after:absolute after:inset-x-3 after:bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-300",
    active && "bg-surface-2 text-brand after:scale-x-100 hover:text-brand",
  );

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const params = await searchParams;
  const status = FILTERS.find((f) => f.key === params.status && f.key !== "all")?.key as TaskStatus | undefined;
  const period: Period = PERIODS.find((p) => p.key === params.period)?.key ?? "any";
  const today = todayKL();
  const range = period === "week" ? weekRange(today) : period === "month" ? monthRange(today) : undefined;
  const db = getDb();
  const { goals, planItems } = linkOptions(db);

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Tasks</h1>
        <div className="flex items-start gap-2">
          <div className="flex-1">
            {/* A quick-added task is "to do" with no date: these filters don't show it. */}
            <QuickAdd scheduleToday={false} hiddenByFilter={(status != null && status !== "todo") || period !== "any"} />
          </div>
          <EmailImportDialog />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="Filter by status" className="flex flex-wrap gap-1">
            {FILTERS.map((f) => {
              const active = (status ?? "all") === f.key;
              return (
                <Link key={f.key} href={href(f.key === "all" ? undefined : f.key, period)} aria-current={active ? "page" : undefined} className={linkCls(active)}>
                  {f.label}
                </Link>
              );
            })}
          </nav>
          <nav aria-label="Filter by period" className="flex flex-wrap gap-1">
            {PERIODS.map((p) => (
              <Link key={p.key} href={href(status, p.key)} aria-current={period === p.key ? "page" : undefined} className={linkCls(period === p.key)}>
                {p.label}
              </Link>
            ))}
          </nav>
        </div>
        {range && (
          <p className="text-xs text-text-muted">
            Scheduled or due {range[0]} to {range[1]}
          </p>
        )}
      </div>
      <TaskList tasks={listTasks(db, { status, range })} goals={goals} planItems={planItems} showSchedule />
    </div>
  );
}
