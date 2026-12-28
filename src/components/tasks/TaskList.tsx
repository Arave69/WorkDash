import type { TaskView } from "@/server/tasks/view";
import { TaskRow } from "./TaskRow";
import type { Option } from "./TaskEditDialog";

export function TaskList({
  tasks,
  goals,
  planItems,
  projects,
  showSchedule,
  choices,
  empty = "No tasks yet.",
}: {
  tasks: TaskView[];
  goals: Option[];
  planItems: Option[];
  projects: Option[];
  showSchedule?: boolean;
  /** Day or extend buttons under each unfinished task. */
  choices?: boolean;
  empty?: string;
}) {
  if (!tasks.length) return <p className="hud-strip py-6 text-center text-sm text-text-muted">{empty}</p>;
  return (
    <ul className="space-y-2">
      {tasks.map((t) => (
        <TaskRow key={t.id} task={t} goals={goals} planItems={planItems} projects={projects} showSchedule={showSchedule} choices={choices} />
      ))}
    </ul>
  );
}
