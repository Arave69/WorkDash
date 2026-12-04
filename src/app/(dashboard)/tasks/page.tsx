import Link from "next/link";
import { getDb } from "@/server/db/client";
import { listTasks, type TaskStatus } from "@/server/tasks/service";
import { linkOptions } from "@/server/options";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { EmailImportDialog } from "@/components/tasks/EmailImportDialog";
import { TaskList } from "@/components/tasks/TaskList";
import { cn } from "@/lib/utils";

const FILTERS: { key: TaskStatus | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "todo", label: "To do" },
  { key: "in_progress", label: "In progress" },
  { key: "done", label: "Done" },
];

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const raw = (await searchParams).status;
  const status = FILTERS.find((f) => f.key === raw && f.key !== "all")?.key as TaskStatus | undefined;
  const db = getDb();
  const { goals, planItems } = linkOptions(db);

  return (
    <div className="space-y-4">
      <div className="hud-strip space-y-3 p-3">
        <h1 className="font-hud text-xl uppercase tracking-[0.14em]">Tasks</h1>
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <QuickAdd scheduleToday={false} placeholder="Add to backlog… (end with ~30m to estimate)" />
          </div>
          <EmailImportDialog />
        </div>
        <nav aria-label="Filter by status" className="flex gap-1">
          {FILTERS.map((f) => {
            const active = (status ?? "all") === f.key;
            return (
              <Link
                key={f.key}
                href={f.key === "all" ? "/tasks" : `/tasks?status=${f.key}`}
                aria-current={active ? "page" : undefined}
                className={cn("rounded-md px-3 py-1.5 text-sm text-text-muted hover:bg-surface-2", active && "bg-surface-2 text-brand")}
              >
                {f.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <TaskList tasks={listTasks(db, { status })} goals={goals} planItems={planItems} showSchedule />
    </div>
  );
}
