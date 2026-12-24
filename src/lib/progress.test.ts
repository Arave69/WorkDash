import { describe, expect, it } from "vitest";
import { progressOf } from "./progress";

describe("progressOf", () => {
  it("prefers steps, then time, then nothing", () => {
    const steps = [{ text: "Map", doneAt: 1 }, { text: "Copy", doneAt: 2 }, { text: "Test load", doneAt: null }];
    expect(progressOf({ estimateMin: 60, totalMin: 30, steps })).toEqual({ kind: "steps", done: 2, open: 1, next: "Test load" });
    expect(progressOf({ estimateMin: 60, totalMin: 30, steps: [] })).toEqual({ kind: "time", pct: 50, overMin: 0 });
    expect(progressOf({ estimateMin: 60, totalMin: 90, steps: [] })).toEqual({ kind: "time", pct: 100, overMin: 30 });
    expect(progressOf({ estimateMin: null, totalMin: 90, steps: [] })).toEqual({ kind: "none" });
    expect(progressOf({ estimateMin: 0, totalMin: 90, steps: [] })).toEqual({ kind: "none" });
  });
  it("has no next step when all are finished", () => {
    expect(progressOf({ estimateMin: null, totalMin: 0, steps: [{ text: "Map", doneAt: 0 }] })).toEqual({ kind: "steps", done: 1, open: 0, next: null });
  });
});
