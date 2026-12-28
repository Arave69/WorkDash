import { describe, expect, it } from "vitest";
import { changedFields, taskFormPatch, withCurrent } from "./changed";

describe("changedFields", () => {
  it("keeps only what changed", () => {
    expect(changedFields<{ title: string; notes: string | null; actualMin: number }>({ title: "A", notes: null, actualMin: 5 }, { title: "A", notes: "x", actualMin: 5 })).toEqual({ notes: "x" });
  });
});

describe("taskFormPatch", () => {
  const before = { title: "A", notes: null as string | null, scheduledFor: "2026-12-07" as string | null, endDate: "2026-12-11" as string | null };

  it("sends the end day on the form with a new start day, also when it is the old end day", () => {
    const days = { scheduledFor: "2026-12-09", endDate: "2026-12-11" };
    expect(taskFormPatch(before, { ...before, ...days })).toEqual(days);
  });
  it("sends only the note when only the note changed", () => {
    expect(taskFormPatch(before, { ...before, notes: "x" })).toEqual({ notes: "x" });
  });
  it("clears both days with the start day", () => {
    expect(taskFormPatch(before, { ...before, scheduledFor: null, endDate: null })).toEqual({ scheduledFor: null, endDate: null });
    expect(taskFormPatch({ ...before, endDate: null }, { ...before, scheduledFor: null, endDate: null })).toEqual({ scheduledFor: null, endDate: null });
  });
  it("sends only the end day when the start day did not change", () => {
    expect(taskFormPatch(before, { ...before, endDate: "2026-12-14" })).toEqual({ endDate: "2026-12-14" });
  });
});

describe("withCurrent", () => {
  it("keeps a link to something no longer listed", () => {
    const o = [{ id: "g1", title: "Goal" }];
    expect(withCurrent(o, "g1")).toEqual(o);
    expect(withCurrent(o, null)).toEqual(o);
    expect(withCurrent(o, "g9")).toEqual([...o, { id: "g9", title: "Current link (finished)" }]);
  });
});
