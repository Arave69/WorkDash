import Link from "next/link";
import { ListChecksIcon } from "lucide-react";
import { navTabCls } from "@/lib/navTab";
import { PillNav } from "@/components/ui/pill-nav";
import { PageTitle } from "@/components/ui/page-title";
import { getDb } from "@/server/db/client";
import { listTasks, type TaskStatus } from "@/server/tasks/service";
import { withDetails } from "@/server/tasks/view";
import { linkOptions } from "@/server/options";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { EmailImportDialog } from "@/components/tasks/EmailImportDialog";
import { TaskList } from "@/components/tasks/TaskList";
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

const linkCls = navTabCls;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const params = await searchParams;
  const status = FILTERS.find((f) => f.key === params.status && f.key !== "all")?.key as TaskStatus | undefined;
  const period: Period = PERIODS.find((p) => p.key === params.period)?.key ?? "any";
  const today = todayKL();
  const range = period === "week" ? weekRange(today) : period === "month" ? monthRange(today) : undefined;
  const db = getDb();
  const { goals, planItems, projects } = linkOptions(db);

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <PageTitle icon={ListChecksIcon}>Tasks</PageTitle>
        <div className="flex items-start gap-2">
          <div className="flex-1">
            {/* A quick-added task is "to do" with no date: these filters don't show it. */}
            <QuickAdd scheduleToday={false} hiddenByFilter={(status != null && status !== "todo") || period !== "any"} />
          </div>
          <EmailImportDialog />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PillNav label="Filter by status">
            {FILTERS.map((f) => {
              const active = (status ?? "all") === f.key;
              return (
                <Link key={f.key} href={href(f.key === "all" ? undefined : f.key, period)} aria-current={active ? "page" : undefined} className={linkCls(active)}>
                  {f.label}
                </Link>
              );
            })}
          </PillNav>
          <PillNav label="Filter by period">
            {PERIODS.map((p) => (
              <Link key={p.key} href={href(status, p.key)} aria-current={period === p.key ? "page" : undefined} className={linkCls(period === p.key)}>
                {p.label}
              </Link>
            ))}
          </PillNav>
        </div>
        {range && (
          <p className="text-xs text-text-muted">
            Scheduled or due {range[0]} to {range[1]}
          </p>
        )}
      </div>
      <TaskList tasks={withDetails(db, listTasks(db, { status, range }), today)} goals={goals} planItems={planItems} projects={projects} showSchedule />
    </div>
  );
}
