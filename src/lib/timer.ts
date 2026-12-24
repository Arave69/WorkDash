import { klInputMs, todayKL } from "./dates";
import { fmtMin } from "./format";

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

/** The running timer. `totalMin` leaves out the stretch that is still running. */
export type Running = { id: string; title: string; startedAt: number; estimateMin: number | null; totalMin: number };

/** What the owner did with the "Still working?" reminder. `key` names the timer it is about. */
export type NudgeState = { key: string; answeredAt: number | null; notifiedAt: number | null };

const HOUR_MS = 60 * 60_000;

/** The state kept in the browser. Anything unreadable counts as none. */
export function parseNudge(raw: string | null): NudgeState | null {
  const isTime = (t: unknown) => t === null || Number.isFinite(t);
  try {
    const s = JSON.parse(raw ?? "");
    return typeof s.key === "string" && isTime(s.answeredAt) && isTime(s.notifiedAt) ? s : null;
  } catch {
    return null;
  }
}

/** The state of this timer. A state kept for another timer says nothing about it. */
export function nudgeFor(r: Running, s: NudgeState | null): NudgeState {
  const key = `${r.id}:${r.startedAt}`;
  return s?.key === key ? s : { key, answeredAt: null, notifiedAt: null };
}

/** When to ask "Still working?". */
export function nudgeDueAt(r: Running, s: NudgeState | null): number {
  const { answeredAt } = nudgeFor(r, s);
  if (answeredAt !== null) return answeredAt + HOUR_MS;
  const left = (r.estimateMin ?? 0) - r.totalMin;
  return r.startedAt + Math.min(left > 0 ? left * 60_000 : HOUR_MS, LONG_TIMER_MS);
}

/** How long the timer has been running, with the task's total when time was logged before. */
export function runningText(r: Running, nowMs: number): string {
  const min = Math.max(0, Math.floor((nowMs - r.startedAt) / 60_000));
  return r.totalMin > 0 ? `${fmtMin(min)} now, ${fmtMin(r.totalMin + min)} in total.` : `${fmtMin(min)} so far.`;
}

/** True once when the reminder falls due, then every hour until it is answered. */
export function shouldNotify(r: Running, s: NudgeState | null, nowMs: number): boolean {
  const due = nudgeDueAt(r, s);
  const { notifiedAt } = nudgeFor(r, s);
  return nowMs >= due && (notifiedAt === null || notifiedAt < due || nowMs - notifiedAt >= HOUR_MS);
}
