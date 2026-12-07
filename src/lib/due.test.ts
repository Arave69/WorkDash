import { describe, expect, it } from "vitest";
import { dueClass } from "./due";

describe("dueClass", () => {
  const today = "2026-12-07";
  it("is danger when past and muted with no date", () => {
    expect(dueClass("2026-12-06", today)).toBe("text-danger");
    expect(dueClass(null, today)).toBe("text-text-muted");
  });
  it("warns within 14 days by default (goals)", () => {
    expect(dueClass("2026-12-21", today)).toBe("text-warning");
    expect(dueClass("2026-12-22", today)).toBe("text-text-muted");
  });
  it("warns within the given window (tasks: 2 days)", () => {
    expect(dueClass("2026-12-09", today, 2)).toBe("text-warning");
    expect(dueClass("2026-12-10", today, 2)).toBe("text-text-muted");
  });
});
