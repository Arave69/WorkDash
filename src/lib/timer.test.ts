import { describe, expect, it } from "vitest";
import { LONG_TIMER_MS, needsStopAnswer, stopTimeFrom } from "./timer";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);

it("asks after more than 3 hours, or once the day has changed", () => {
  const start = at("2026-12-07", "09:00");
  expect(needsStopAnswer(start, start + LONG_TIMER_MS)).toBe(false);
  expect(needsStopAnswer(start, start + LONG_TIMER_MS + 1)).toBe(true);
  expect(needsStopAnswer(at("2026-12-07", "23:50"), at("2026-12-08", "00:05"))).toBe(true);
});

describe("stopTimeFrom", () => {
  const start = Date.parse("2026-12-24T09:00:40+08:00");
  const now = Date.parse("2026-12-24T14:10:20+08:00");
  it("keeps a time between the start and now", () => {
    expect(stopTimeFrom("2026-12-24T12:00", start, now)).toBe(Date.parse("2026-12-24T12:00:00+08:00"));
  });
  it("moves the start's own minute up to the start", () => expect(stopTimeFrom("2026-12-24T09:00", start, now)).toBe(start));
  it("accepts the current minute", () => {
    expect(stopTimeFrom("2026-12-24T14:10", start, now)).toBe(Date.parse("2026-12-24T14:10:00+08:00"));
  });
  it("refuses empty or out-of-range values", () => {
    for (const v of ["", "2026-12-24T08:59", "2026-12-24T14:11"]) expect(stopTimeFrom(v, start, now)).toBeNull();
  });
});
