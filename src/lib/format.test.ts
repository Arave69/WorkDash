import { describe, expect, it } from "vitest";
import { fmtClock, longDay, loggedSummary, parseMinutes, timeAgo } from "./format";

const MIN = 60_000;

describe("timeAgo", () => {
  it("says just now under a minute, and for clock skew", () => {
    expect(timeAgo(59_000)).toBe("just now");
    expect(timeAgo(-5_000)).toBe("just now");
  });
  it("counts minutes, hours, then days", () => {
    expect(timeAgo(5 * MIN)).toBe("5m ago");
    expect(timeAgo(59 * MIN)).toBe("59m ago");
    expect(timeAgo(60 * MIN)).toBe("1h ago");
    expect(timeAgo(23 * 60 * MIN + 59 * MIN)).toBe("23h ago");
    expect(timeAgo(49 * 60 * MIN)).toBe("2d ago");
  });
});

describe("fmtClock", () => {
  it("shows minutes and seconds under an hour", () => {
    expect(fmtClock(0)).toBe("00:00");
    expect(fmtClock(3599)).toBe("59:59");
  });
  it("adds hours from one hour on", () => {
    expect(fmtClock(3600)).toBe("1:00:00");
    expect(fmtClock(72_046)).toBe("20:00:46");
  });
});

describe("parseMinutes", () => {
  it("reads hours, minutes and both", () => {
    expect(parseMinutes("1h30m")).toBe(90);
    expect(parseMinutes("45m")).toBe(45);
    expect(parseMinutes("90m")).toBe(90);
    expect(parseMinutes("2h")).toBe(120);
    expect(parseMinutes("1.5h")).toBe(90);
    expect(parseMinutes("100h")).toBe(6000);
  });
  it("gives null for no time", () => {
    expect(parseMinutes("abc")).toBeNull();
    expect(parseMinutes("0m")).toBeNull();
    expect(parseMinutes("")).toBeNull();
    expect(parseMinutes("45")).toBeNull();
  });
});

describe("longDay", () => {
  it("says a day in words", () => {
    expect(longDay("2026-12-28")).toBe("Monday, 28 December 2026");
  });
});

describe("loggedSummary", () => {
  it("lists what a day holds", () => {
    expect(loggedSummary(3, 2, 250)).toBe("3 tasks finished, 2 steps done, 4h10m logged.");
    expect(loggedSummary(1, 1, 45)).toBe("1 task finished, 1 step done, 45m logged.");
  });
  it("leaves out parts that are zero", () => {
    expect(loggedSummary(0, 2, 0)).toBe("2 steps done.");
    expect(loggedSummary(1, 0, 60)).toBe("1 task finished, 1h logged.");
  });
  it("says so when there is nothing", () => {
    expect(loggedSummary(0, 0, 0)).toBe("Nothing was logged this day.");
  });
});
