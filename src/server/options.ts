import type { Db } from "@/server/db/client";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { listGoals } from "@/server/goals/service";
import { listPlanItems } from "@/server/growth/service";

/** Select options for linking tasks to goals and growth items. */
export function linkOptions(db: Db): { goals: Option[]; planItems: Option[] } {
  return {
    goals: listGoals(db, { status: "active" }).map((g) => ({ id: g.id, title: g.title })),
    planItems: listPlanItems(db)
      .filter((p) => p.status !== "done")
      .map((p) => ({ id: p.id, title: p.title })),
  };
}
