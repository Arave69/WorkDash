import { klInputMs, todayKL } from "./dates";

export const LONG_TIMER_MS = 3 * 60 * 60_000;

/** When the timer that started at `startedAt` really stopped; `at: null` logs nothing. An answer about another start is ignored. */
export type StopChoice = { startedAt: number; at: number | null };

/** True when the timer was probably forgotten: over 3 hours, or started on another Kuala Lumpur day. */
export function needsStopAnswer(startedAt: number, nowMs: number): boolean {
  return nowMs - startedAt > LONG_TIMER_MS || todayKL(new Date(startedAt)) !== todayKL(new Date(nowMs));
}

/** The stop time typed into the field, or null when it is empty or outside the timer. */
export function stopTimeFrom(value: string, startedAt: number, nowMs: number): number | null {
  const at = klInputMs(value);
  // The field has minutes only, so the start's minute and the current minute both count.
  const min = (ms: number) => Math.floor(ms / 60_000);
  if (Number.isNaN(at) || min(at) < min(startedAt) || min(at) > min(nowMs)) return null;
  return Math.max(startedAt, at);
}
