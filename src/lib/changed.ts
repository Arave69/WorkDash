import type { Option } from "@/components/tasks/TaskEditDialog";

/** The keys of `after` whose value differs, so a save never overwrites what was not edited. */
export function changedFields<T extends object>(before: T, after: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(after).filter(([k, v]) => v !== before[k as keyof T])) as Partial<T>;
}

/** What the edit form sends. A new start day always goes with the form's end day: alone, the server would work out its own. */
export function taskFormPatch<T extends { scheduledFor: string | null; endDate: string | null }>(before: T, form: Partial<T> & Pick<T, "endDate">): Partial<T> {
  const patch = changedFields(before, form);
  return "scheduledFor" in patch ? { ...patch, endDate: form.endDate } : patch;
}

/** Lists leave out finished items. Without this, saving a form would drop a link to one. */
export function withCurrent(options: Option[], id: string | null): Option[] {
  return id && !options.some((o) => o.id === id) ? [...options, { id, title: "Current link (finished)" }] : options;
}
