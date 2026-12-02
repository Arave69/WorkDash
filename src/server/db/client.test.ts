import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "./client";
import { goals, planItems, tasks } from "./schema";

describe("createDb", () => {
  it("applies migrations and enforces ON DELETE SET NULL", () => {
    const db = createDb(":memory:");
    const g = db.insert(goals).values({ title: "Learn dbt", horizon: "short" }).returning().get();
    db.insert(tasks).values({ title: "Read docs", goalId: g.id }).run();
    db.insert(planItems).values({ kind: "skill", title: "dbt", goalId: g.id }).run();

    db.delete(goals).where(eq(goals.id, g.id)).run();

    expect(db.select().from(tasks).all()).toHaveLength(1);
    expect(db.select().from(tasks).get()!.goalId).toBeNull();
    expect(db.select().from(planItems).get()!.goalId).toBeNull();
  });
});
