import { addDays } from "./dates";

/** Colour class for a target date: danger when past, warning within 14 days. */
export function dueClass(target: string | null, today: string): string {
  if (!target) return "text-text-muted";
  if (target < today) return "text-danger";
  if (target <= addDays(today, 14)) return "text-warning";
  return "text-text-muted";
}
