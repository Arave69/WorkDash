import { addDays } from "./dates";

/** Colour class for a target date: danger when past, warning within `warnDays` (goals 14, tasks 2). */
export function dueClass(target: string | null, today: string, warnDays = 14): string {
  if (!target) return "text-text-muted";
  if (target < today) return "text-danger";
  if (target <= addDays(today, warnDays)) return "text-warning";
  return "text-text-muted";
}
