import { expect, it } from "vitest";
import { LONG_TIMER_MS, needsStopAnswer } from "./timer";

const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`);

it("asks after more than 3 hours, or once the day has changed", () => {
  const start = at("2026-12-07", "09:00");
  expect(needsStopAnswer(start, start + LONG_TIMER_MS)).toBe(false);
  expect(needsStopAnswer(start, start + LONG_TIMER_MS + 1)).toBe(true);
  expect(needsStopAnswer(at("2026-12-07", "23:50"), at("2026-12-08", "00:05"))).toBe(true);
});
