import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { planItems, tasks } from "@/server/db/schema";
import { createTask, setTaskStatus } from "@/server/tasks/service";
import { createGoal, deleteGoal, goalProgress, linkTaskToGoal, listGoals } from "./service";

describe("goalProgress", () => {
  it("is 0 with no linked tasks", () => expect(goalProgress(null, [])).toBe(0));
  it("is done/total rounded", () =>
    expect(goalProgress(null, [{ status: "done" }, { status: "todo" }, { status: "done" }])).toBe(67));
  it("uses the manual value when set", () => expect(goalProgress(40, [{ status: "done" }])).toBe(40));
});

describe("goal service", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });

  it("lists goals with progress from linked tasks", () => {
    const g = createGoal(db, { title: "Ship dashboard", horizon: "short" });
    const a = createTask(db, { title: "A" });
    const b = createTask(db, { title: "B" });
    linkTaskToGoal(db, a.id, g.id);
    linkTaskToGoal(db, b.id, g.id);
    setTaskStatus(db, a.id, "done", 1);
    const [row] = listGoals(db);
    expect(row).toMatchObject({ id: g.id, progress: 50, taskCount: 2, doneCount: 1 });
  });

  it("deleting a goal unlinks its tasks and plan items but keeps them", () => {
    const g = createGoal(db, { title: "G", horizon: "long" });
    createTask(db, { title: "T", goalId: g.id });
    db.insert(planItems).values({ kind: "skill", title: "S", goalId: g.id }).run();
    deleteGoal(db, g.id);
    expect(db.select().from(tasks).all()).toMatchObject([{ title: "T", goalId: null }]);
    expect(db.select().from(planItems).all()).toMatchObject([{ title: "S", goalId: null }]);
  });

  it("filters by horizon", () => {
    createGoal(db, { title: "S", horizon: "short" });
    createGoal(db, { title: "L", horizon: "long" });
    expect(listGoals(db, { horizon: "long" }).map((g) => g.title)).toEqual(["L"]);
  });
});
