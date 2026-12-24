import { addDays, isPlanDate, isWeekend, weekRange } from "./dates";

export type Span = { scheduledFor: string | null; endDate: string | null; includeWeekends: boolean };

/** Counted days from `from` to `to`, both included. Weekends count only when `weekends` is true. */
export function countDays(from: string, to: string, weekends: boolean): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (weekends || !isWeekend(d)) n++;
  return n;
}

/** The nth counted day after `day`. */
function daysAfter(day: string, n: number, weekends: boolean): string {
  let d = day;
  for (let left = n; left > 0; ) {
    d = addDays(d, 1);
    if (weekends || !isWeekend(d)) left--;
  }
  return d;
}

/** End day of a task that takes `days` counted days from `start`; null for a one-day task. */
export function endFor(start: string, days: number, weekends: boolean): string | null {
  return days <= 1 ? null : daysAfter(addDays(start, -1), days, weekends);
}

export function spanState(
  s: Span,
  day: string,
): { kind: "none" } | { kind: "single" } | { kind: "off" } | { kind: "day"; n: number; of: number } | { kind: "over"; days: number } {
  if (!s.scheduledFor) return { kind: "none" };
  if (!s.endDate) return { kind: "single" };
  if (day < s.scheduledFor || (!s.includeWeekends && isWeekend(day))) return { kind: "off" };
  if (day > s.endDate) return { kind: "over", days: countDays(addDays(s.endDate, 1), day, s.includeWeekends) };
  return {
    kind: "day",
    n: countDays(s.scheduledFor, day, s.includeWeekends),
    of: countDays(s.scheduledFor, s.endDate, s.includeWeekends),
  };
}

/** A new start day, keeping the length in counted days. */
export function moveSpan(s: Span, newStart: string): { scheduledFor: string; endDate: string | null } {
  const days = s.scheduledFor && s.endDate ? countDays(s.scheduledFor, s.endDate, s.includeWeekends) : 1;
  return { scheduledFor: newStart, endDate: endFor(newStart, days, s.includeWeekends) };
}

/** New end day, `days` counted days after the later of the current end and today. */
export function extendSpan(s: Span, days: number, today: string): string {
  const end = s.endDate ?? s.scheduledFor ?? today;
  return daysAfter(end > today ? end : today, days, s.includeWeekends);
}

export function nextWorkday(day: string): string {
  return daysAfter(day, 1, false);
}

/** The first Monday after `day`. */
export function nextMonday(day: string): string {
  return addDays(weekRange(day)[0], 7);
}

/** "Day 3 of 5" or "2 days over", for a multi-day task. */
export function spanLabel(s: ReturnType<typeof spanState>): string | null {
  if (s.kind === "day") return `Day ${s.n} of ${s.of}`;
  if (s.kind === "over") return `${s.days} ${s.days === 1 ? "day" : "days"} over`;
  return null;
}

/** What a form's end day should show once its start day is changed to `start`: the length is kept. */
export function endAfterMove(s: Span, start: string): string {
  if (start && start !== s.scheduledFor && isPlanDate(start)) return moveSpan(s, start).endDate ?? "";
  return start ? (s.endDate ?? "") : "";
}

/** Two years, a leap day included. Days are counted one by one, so a mistyped year would slow every page that shows the task. */
export const MAX_SPAN_MS = 731 * 86_400_000;

/** Why a form's end day cannot be saved with its start day, or null. */
export function endDayProblem(start: string | null, end: string | null): string | null {
  if (!end) return null;
  if (!start) return "An end day needs a start day.";
  if (end < start) return "The end day is before the start day.";
  return Date.parse(end) - Date.parse(start) > MAX_SPAN_MS ? "The end day is more than 2 years after the start day." : null;
}
