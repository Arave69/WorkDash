import type { Db } from "@/server/db/client";
import { experiences, goals, planItems, projects, tasks } from "@/server/db/schema";
import { isProjectVisible } from "@/server/projects/service";
import type { Lookup } from "./describe";

/** Current values for Approval Cards. A hidden project's name never enters it. */
export function buildLookup(db: Db): Lookup {
  return {
    tasks: new Map(db.select().from(tasks).all().map((t) => [t.id, t])),
    goals: new Map(db.select().from(goals).all().map((g) => [g.id, g.title])),
    planItems: new Map(db.select().from(planItems).all().map((p) => [p.id, p])),
    experiences: new Map(db.select().from(experiences).all().map((e) => [e.id, `${e.role} at ${e.company}`])),
    projects: new Map(db.select().from(projects).all().map((p) => [p.id, isProjectVisible(p) ? p.name : null])),
  };
}
