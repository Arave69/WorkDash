import { asc, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import type { Option } from "@/components/tasks/TaskEditDialog";
import { listGoals } from "@/server/goals/service";
import { listPlanItems } from "@/server/growth/service";
import { projects } from "@/server/db/schema";

/** Select options for linking tasks to goals and growth items. */
export function linkOptions(db: Db): { goals: Option[]; planItems: Option[]; projects: Option[] } {
  return {
    goals: listGoals(db, { status: "active" }).map((g) => ({ id: g.id, title: g.title })),
    planItems: listPlanItems(db)
      .filter((p) => p.status !== "done")
      .map((p) => ({ id: p.id, title: p.title })),
    // All statuses, so a task linked to a done project still shows its name; Current first.
    projects: db
      .select({ id: projects.id, title: projects.name, hidden: projects.hiddenFromClaude })
      .from(projects)
      .orderBy(sql`case ${projects.status} when 'in_progress' then 0 when 'planned' then 1 else 2 end`, asc(projects.name))
      .all(),
  };
}
