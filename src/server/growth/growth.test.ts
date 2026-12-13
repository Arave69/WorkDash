import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db/client";
import { planItemInput } from "./schemas";
import { createPlanItem, deletePlanItem, listPlanItems, updatePlanItem } from "./service";

describe("growth service", () => {
  let db: Db;
  beforeEach(() => {
    db = createDb(":memory:");
  });

  it("sets completedAt when marked done and clears it when reopened", () => {
    const p = createPlanItem(db, { kind: "certification", title: "AWS DEA" });
    expect(updatePlanItem(db, p.id, { status: "done" }, 5_000).completedAt).toBe(5_000);
    expect(updatePlanItem(db, p.id, { status: "in_progress" }, 6_000).completedAt).toBeNull();
  });

  it("keeps completedAt when a done item is edited without a status change", () => {
    const p = createPlanItem(db, { kind: "skill", title: "dbt" });
    updatePlanItem(db, p.id, { status: "done" }, 5_000);
    expect(updatePlanItem(db, p.id, { title: "dbt core" }, 9_000).completedAt).toBe(5_000);
  });

  it("lists by kind", () => {
    createPlanItem(db, { kind: "skill", title: "dbt" });
    createPlanItem(db, { kind: "achievement", title: "Dashboard" });
    expect(listPlanItems(db, "skill").map((p) => p.title)).toEqual(["dbt"]);
    expect(listPlanItems(db)).toHaveLength(2);
  });

  it("deletes an item", () => {
    const p = createPlanItem(db, { kind: "skill", title: "dbt" });
    deletePlanItem(db, p.id);
    expect(listPlanItems(db)).toHaveLength(0);
  });
});

describe("planItemInput", () => {
  it("rejects kind project", () => expect(planItemInput.safeParse({ kind: "project", title: "x" }).success).toBe(false));
  const base = { kind: "achievement", title: "Dashboard" } as const;
  it("accepts an https url", () => expect(planItemInput.safeParse({ ...base, url: "https://github.com/x" }).success).toBe(true));
  it("rejects a javascript: url", () => expect(planItemInput.safeParse({ ...base, url: "javascript:alert(1)" }).success).toBe(false));
  it("rejects a non-url", () => expect(planItemInput.safeParse({ ...base, url: "not a url" }).success).toBe(false));
});
