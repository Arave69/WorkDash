import { todayKL } from "./dates";

export const LONG_TIMER_MS = 3 * 60 * 60_000;

/** When the work really stopped, or "discard" to log nothing. */
export type StopChoice = { at: number } | "discard";

/** True when the timer was probably forgotten: over 3 hours, or started on another Kuala Lumpur day. */
export function needsStopAnswer(startedAt: number, nowMs: number): boolean {
  return nowMs - startedAt > LONG_TIMER_MS || todayKL(new Date(startedAt)) !== todayKL(new Date(nowMs));
}
