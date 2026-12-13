import { describe, expect, it } from "vitest";
import { growthCounts, labCounts } from "./stats";

describe("today stats", () => {
  it("labCounts counts each status and zeroes when empty", () => {
    expect(labCounts([])).toEqual({ active: 0, submitted: 0, reviewed: 0 });
    expect(labCounts([{ status: "active" }, { status: "reviewed" }, { status: "active" }])).toEqual({
      active: 2,
      submitted: 0,
      reviewed: 1,
    });
  });

  it("growthCounts counts in-progress items and done certifications only", () => {
    expect(growthCounts([])).toEqual({ inProgress: 0, certsDone: 0 });
    expect(
      growthCounts([
        { kind: "skill", status: "in_progress" },
        { kind: "certification", status: "in_progress" },
        { kind: "certification", status: "done" },
        { kind: "achievement", status: "done" },
      ]),
    ).toEqual({ inProgress: 2, certsDone: 1 });
  });
});
