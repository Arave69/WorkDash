import { describe, expect, it } from "vitest";
import { countDays, endAfterMove, endDayProblem, endFor, extendSpan, moveSpan, nextMonday, nextWorkday, spanState, spanLabel } from "./span";

// 2026-12-07 is a Monday
it("counts working days", () => {
  expect(endFor("2026-12-07", 5, false)).toBe("2026-12-11");
  expect(endFor("2026-12-09", 5, false)).toBe("2026-12-15");
  expect(endFor("2026-12-07", 7, true)).toBe("2026-12-13");
  expect(endFor("2026-12-31", 3, false)).toBe("2027-01-04");
  expect(endFor("2026-12-07", 1, false)).toBeNull();
  expect(countDays("2026-12-07", "2026-12-13", false)).toBe(5);
  expect(countDays("2026-12-07", "2026-12-13", true)).toBe(7);
  expect(countDays("2026-12-12", "2026-12-13", false)).toBe(0);
  expect(countDays("2026-12-08", "2026-12-07", true)).toBe(0);
});
it("says which day of the span it is", () => {
  const s = { scheduledFor: "2026-12-09", endDate: "2026-12-15", includeWeekends: false };
  expect(spanState(s, "2026-12-08")).toEqual({ kind: "off" });
  expect(spanState(s, "2026-12-09")).toEqual({ kind: "day", n: 1, of: 5 });
  expect(spanState(s, "2026-12-12")).toEqual({ kind: "off" });
  expect(spanState(s, "2026-12-14")).toEqual({ kind: "day", n: 4, of: 5 });
  expect(spanState(s, "2026-12-15")).toEqual({ kind: "day", n: 5, of: 5 });
  expect(spanState(s, "2026-12-17")).toEqual({ kind: "over", days: 2 });
  expect(spanState(s, "2026-12-19")).toEqual({ kind: "off" });
  expect(spanState({ ...s, includeWeekends: true }, "2026-12-12")).toEqual({ kind: "day", n: 4, of: 7 });
  expect(spanState({ ...s, endDate: null }, "2026-12-12")).toEqual({ kind: "single" });
  expect(spanState({ ...s, scheduledFor: null, endDate: null }, "2026-12-12")).toEqual({ kind: "none" });
});
it("moves and extends", () => {
  const s = { scheduledFor: "2026-12-07", endDate: "2026-12-11", includeWeekends: false };
  expect(moveSpan(s, "2026-12-11")).toEqual({ scheduledFor: "2026-12-11", endDate: "2026-12-17" });
  expect(moveSpan({ ...s, endDate: null }, "2026-12-11")).toEqual({ scheduledFor: "2026-12-11", endDate: null });
  expect(extendSpan(s, 1, "2026-12-09")).toBe("2026-12-14");
  expect(extendSpan(s, 1, "2026-12-16")).toBe("2026-12-17"); // already over
  expect(extendSpan({ ...s, endDate: null }, 1, "2026-12-07")).toBe("2026-12-08");
  expect(nextWorkday("2026-12-11")).toBe("2026-12-14");
  expect(nextMonday("2026-12-07")).toBe("2026-12-14");
  expect(nextMonday("2026-12-13")).toBe("2026-12-14");
});

describe("spanLabel", () => {
  it("names the day of a running task", () => expect(spanLabel({ kind: "day", n: 3, of: 5 })).toBe("Day 3 of 5"));
  it("counts days over", () => {
    expect(spanLabel({ kind: "over", days: 1 })).toBe("1 day over");
    expect(spanLabel({ kind: "over", days: 2 })).toBe("2 days over");
  });
  it("says nothing otherwise", () => expect(spanLabel({ kind: "single" })).toBeNull());
});

it("says why an end day cannot be saved", () => {
  expect(endDayProblem(null, "2026-12-09")).toBe("An end day needs a start day.");
  expect(endDayProblem("2026-12-09", "2026-12-08")).toBe("The end day is before the start day.");
  expect(endDayProblem("2026-12-09", "2026-12-09")).toBeNull();
  expect(endDayProblem(null, null)).toBeNull();
  expect(endDayProblem("2026-12-07", "2028-12-07")).toBeNull(); // 731 days after
  expect(endDayProblem("2026-12-07", "2028-12-08")).toBe("The end day is more than 2 years after the start day.");
});

it("shows the end day a new start day will give", () => {
  const s = { scheduledFor: "2026-12-07", endDate: "2026-12-09", includeWeekends: false };
  expect(endAfterMove(s, "2026-12-10")).toBe("2026-12-14");
  expect(endAfterMove(s, "2026-12-07")).toBe("2026-12-09");
  expect(endAfterMove(s, "")).toBe("");
  expect(endAfterMove({ ...s, endDate: null }, "2026-12-10")).toBe("");
});
