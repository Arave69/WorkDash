import { describe, expect, it } from "vitest";
import { progressOf, progressText } from "./progress";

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

describe("progressText", () => {
  const steps = (done: number, open: number, next: string | null) => ({ kind: "steps" as const, done, open, next });
  it("names the next step", () => expect(progressText(steps(2, 1, "Test load"), 0, null)).toBe("2 done · next: Test load"));
  it("leaves next out when none is open", () => expect(progressText(steps(2, 0, null), 0, null)).toBe("2 done"));
  it("adds a plain count above 12 steps", () => expect(progressText(steps(2, 11, "A"), 0, null)).toBe("2 done · next: A · 13 steps"));
  it("shows time against the estimate", () => expect(progressText({ kind: "time", pct: 50, overMin: 0 }, 90, 180)).toBe("1h30m of 3h"));
  it("says how much over", () => expect(progressText({ kind: "time", pct: 100, overMin: 30 }, 210, 180)).toBe("30m over 3h"));
});
