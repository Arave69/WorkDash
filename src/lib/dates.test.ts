import { describe, expect, it } from "vitest";
import { addDays, todayKL } from "./dates";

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
