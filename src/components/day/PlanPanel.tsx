import { SunriseIcon } from "lucide-react";
import { fmtMin } from "@/lib/format";
import type { TaskView } from "@/server/tasks/view";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { TaskList } from "@/components/tasks/TaskList";
import { HudPanel } from "@/components/ui/hud-panel";
import { StartDayButton } from "./StartDayButton";

type Props = {
  day: string;
  estimateMin: number;
  earlier: TaskView[];
  dueSoon: TaskView[];
  goals: Option[];
  planItems: Option[];
  projects: Option[];
  /** Today's list with its quick add. */
  children: React.ReactNode;
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </div>
  );
}

export function PlanPanel({ day, estimateMin, earlier, dueSoon, children, ...options }: Props) {
  return (
    <div id="plan" className="scroll-mt-24">
      <HudPanel title="Plan your day" icon={SunriseIcon}>
        <div className="space-y-5">
          {earlier.length > 0 && (
            <Section title="Left from earlier days">
              <TaskList tasks={earlier} {...options} showSchedule choices />
            </Section>
          )}
          <Section title="On today">{children}</Section>
          {dueSoon.length > 0 && (
            <Section title="Due soon, no day yet">
              <TaskList tasks={dueSoon} {...options} choices />
            </Section>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-3">
            {estimateMin > 0 && <p className="mr-auto text-sm text-text-muted tabular-nums">{fmtMin(estimateMin)} estimated for today</p>}
            <StartDayButton day={day} />
          </div>
        </div>
      </HudPanel>
    </div>
  );
}
