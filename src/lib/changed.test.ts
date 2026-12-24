import { describe, expect, it } from "vitest";
import { changedFields, withCurrent } from "./changed";

describe("changedFields", () => {
  it("keeps only what changed", () => {
    expect(changedFields<{ title: string; notes: string | null; actualMin: number }>({ title: "A", notes: null, actualMin: 5 }, { title: "A", notes: "x", actualMin: 5 })).toEqual({ notes: "x" });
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
