import { MAX_BLOCKS, progressOf, progressText } from "@/lib/progress";
import { cn } from "@/lib/utils";
import type { TaskView } from "@/server/tasks/view";

/** Finished steps as blocks, or logged time against the estimate. The words carry it for screen readers. */
export function TaskProgress({ task }: { task: TaskView }) {
  const p = progressOf(task);
  if (p.kind === "none") return null;
  const over = p.kind === "time" && p.overMin > 0;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      {p.kind === "time" ? (
        <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
          <span className={cn("block h-full", over ? "bg-warning" : "bg-brand")} style={{ width: `${p.pct}%` }} />
        </span>
      ) : (
        p.done + p.open <= MAX_BLOCKS && (
          <span aria-hidden="true" className="flex gap-0.5">
            {Array.from({ length: p.done + p.open }, (_, i) => (
              <span key={i} className={cn("h-1.5 w-3 rounded-sm", i < p.done ? "bg-brand" : "border border-border-strong")} />
            ))}
          </span>
        )
      )}
      <span className={cn("min-w-0 text-xs break-words", over ? "text-warning" : "text-text-muted")}>
        {progressText(p, task.totalMin, task.estimateMin)}
        {p.kind === "steps" && <span className="sr-only">, {p.open} open</span>}
      </span>
    </div>
  );
}
