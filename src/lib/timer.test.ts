import { describe, expect, it } from "vitest";
import { LONG_TIMER_MS, needsStopAnswer, nudgeDueAt, nudgeFor, parseNudge, runningText, shouldNotify, stopTimeFrom } from "./timer";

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

describe("the \"Still working?\" reminder", () => {
  const MIN = 60_000;
  const r = { id: "t", title: "T", startedAt: 0, estimateMin: 90, totalMin: 60 };
  it("is due at the estimate, or after an hour", () => {
    expect(nudgeDueAt(r, null)).toBe(30 * MIN);
    expect(nudgeDueAt({ ...r, estimateMin: null }, null)).toBe(60 * MIN);
    expect(nudgeDueAt({ ...r, totalMin: 90 }, null)).toBe(60 * MIN);
    expect(nudgeDueAt({ ...r, estimateMin: 600, totalMin: 0 }, null)).toBe(180 * MIN);
    expect(nudgeDueAt(r, { key: "t:0", answeredAt: 40 * MIN, notifiedAt: 30 * MIN })).toBe(100 * MIN);
    expect(nudgeDueAt(r, { key: "other:0", answeredAt: 40 * MIN, notifiedAt: null })).toBe(30 * MIN);
  });
  it("stays away for an hour after an answer, also past 3 hours", () => {
    expect(nudgeDueAt(r, { key: "t:0", answeredAt: 200 * MIN, notifiedAt: null })).toBe(260 * MIN);
  });
  it("notifies once, then hourly while unanswered", () => {
    const s = { key: "t:0", answeredAt: null, notifiedAt: 30 * MIN };
    expect(shouldNotify(r, null, 29 * MIN)).toBe(false);
    expect(shouldNotify(r, null, 30 * MIN)).toBe(true);
    expect(shouldNotify(r, s, 45 * MIN)).toBe(false);
    expect(shouldNotify(r, s, 90 * MIN)).toBe(true);
  });
  it("notifies again an hour after an answer, and at once for another timer", () => {
    expect(shouldNotify(r, { key: "t:0", answeredAt: 80 * MIN, notifiedAt: 79 * MIN }, 139 * MIN)).toBe(false);
    expect(shouldNotify(r, { key: "t:0", answeredAt: 80 * MIN, notifiedAt: 90 * MIN }, 140 * MIN)).toBe(true);
    expect(shouldNotify(r, { key: "other:0", answeredAt: null, notifiedAt: 29 * MIN }, 30 * MIN)).toBe(true);
  });
  it("says how long the timer runs, and the total when time was logged before", () => {
    expect(runningText({ ...r, totalMin: 0 }, 65 * MIN + 59_000)).toBe("1h5m so far.");
    expect(runningText({ ...r, totalMin: 85 }, 5 * MIN)).toBe("5m now, 1h30m in total.");
    expect(runningText({ ...r, startedAt: 10 * MIN, totalMin: 0 }, 9 * MIN)).toBe("0m so far.");
  });
  it("keeps the state of its own timer only", () => {
    const own = { key: "t:0", answeredAt: 1, notifiedAt: 2 };
    expect(nudgeFor(r, own)).toEqual(own);
    expect(nudgeFor(r, { ...own, key: "t:5" })).toEqual({ key: "t:0", answeredAt: null, notifiedAt: null });
  });
  it("reads a stored state, and treats anything else as none", () => {
    const s = { key: "t:0", answeredAt: null, notifiedAt: 5 };
    expect(parseNudge(JSON.stringify(s))).toEqual(s);
    for (const bad of [null, "", "{", "null", "5", "[]", '{"key":"t:0"}', '{"key":1,"answeredAt":null,"notifiedAt":null}', '{"key":"t:0","answeredAt":"5","notifiedAt":null}']) {
      expect(parseNudge(bad)).toBeNull();
    }
  });
});
