import { ChevronRightIcon } from "lucide-react";
import type { TaskView } from "@/server/tasks/view";
import { OrphanAfterStops } from "@/components/tasks/AfterStop";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { TaskList } from "@/components/tasks/TaskList";

type Props = {
  tasks: TaskView[];
  /** Unfinished from earlier days. Left out where the page lists them itself. */
  earlier?: TaskView[];
  earlierOpen?: boolean;
  /** Every task with a row on the page. */
  visibleIds: string[];
  goals: Option[];
  planItems: Option[];
  projects: Option[];
};

/** Quick add and today's list. */
export function TodayTasks({ tasks, earlier, earlierOpen, visibleIds, ...options }: Props) {
  return (
    <div className="space-y-4">
      <QuickAdd scheduleToday />
      <OrphanAfterStops visibleIds={visibleIds} />
      <TaskList tasks={tasks} {...options} empty="Nothing planned yet. Add your first task above." />
      {!!earlier?.length && (
        <details open={earlierOpen} className="hud-details group border-t border-border pt-4">
          <summary className="mb-3 flex cursor-pointer list-none items-center gap-2 text-sm font-medium text-warning">
            <ChevronRightIcon aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
            Unfinished from earlier days · {earlier.length}
          </summary>
          <TaskList tasks={earlier} {...options} showSchedule />
        </details>
      )}
    </div>
  );
}
