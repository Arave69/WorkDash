import { Button } from "@/components/ui/button";
import { todayKL } from "@/lib/dates";
import { nextWorkday } from "@/lib/span";
import type { TaskView } from "@/server/tasks/view";
import { week } from "./DurationDialog";
import { dayName } from "./TaskDay";

type Props = {
  task: TaskView;
  onMove: (day: string | null) => void;
  /** Gets the button, so focus can go back to it when the dialog closes. */
  onPick: (opener: HTMLElement) => void;
  onExtend: (days: number) => void;
};

/** The day or extend choices as buttons, for pages that ask the owner to decide. */
export function TaskChoices({ task, onMove, onPick, onExtend }: Props) {
  const today = todayKL();
  const choice = (label: string, onClick: (button: HTMLElement) => void) => (
    <Button key={label} type="button" size="xs" variant="secondary" aria-label={`${label}: "${task.title}"`} onClick={(e) => onClick(e.currentTarget)}>
      {label}
    </Button>
  );
  // Each click reads today again: the page may be from yesterday.
  return (
    <div className="touch-targets mt-2 flex flex-wrap gap-1">
      {!task.scheduledFor ? (
        choice("Add to today", () => onMove(todayKL()))
      ) : task.endDate ? (
        <>
          {choice("Extend by a day", () => onExtend(1))}
          {choice("Extend by a week", () => onExtend(week(task.includeWeekends)))}
        </>
      ) : (
        <>
          {task.scheduledFor !== today && choice("Today", () => onMove(todayKL()))}
          {choice(dayName(nextWorkday(today), today), () => onMove(nextWorkday(todayKL())))}
          {choice("Pick a day…", onPick)}
          {choice("Backlog", () => onMove(null))}
        </>
      )}
    </div>
  );
}
