import type { Db } from "@/server/db/client";
import type { Option } from "@/components/tasks/TaskEditDialog";

/** Select options for linking tasks to goals and growth items. Filled in as those modules land. */
export function linkOptions(_db: Db): { goals: Option[]; planItems: Option[] } {
  return { goals: [], planItems: [] };
}
