import { describe, expect, it } from "vitest";
import { addDays, monthRange, todayKL, weekRange } from "./dates";

describe("weekRange", () => {
  it("runs Monday to Sunday", () => expect(weekRange("2026-12-09")).toEqual(["2026-12-07", "2026-12-13"]));
  it("puts Sunday at the end of its week", () => expect(weekRange("2026-12-13")).toEqual(["2026-12-07", "2026-12-13"]));
  it("crosses a year boundary", () => expect(weekRange("2027-01-01")).toEqual(["2026-12-28", "2027-01-03"]));
});

describe("monthRange", () => {
  it("handles a leap February", () => expect(monthRange("2028-02-10")).toEqual(["2028-02-01", "2028-02-29"]));
  it("handles December", () => expect(monthRange("2026-12-07")).toEqual(["2026-12-01", "2026-12-31"]));
});

describe("todayKL", () => {
  it("rolls over at KL midnight, not UTC midnight", () => {
    expect(todayKL(new Date("2026-12-02T16:30:00Z"))).toBe("2026-12-03");
  });
  it("stays on the same day before KL midnight", () => {
    expect(todayKL(new Date("2026-12-02T15:59:00Z"))).toBe("2026-12-02");
  });
});

describe("addDays", () => {
  it("crosses a year boundary", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("goes back across a short month", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
