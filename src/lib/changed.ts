import type { Option } from "@/components/tasks/TaskEditDialog";

/** The keys of `after` whose value differs, so a save never overwrites what was not edited. */
export function changedFields<T extends object>(before: T, after: Partial<T>): Partial<T> {
  return Object.fromEntries(Object.entries(after).filter(([k, v]) => v !== before[k as keyof T])) as Partial<T>;
}

/** Lists leave out finished items. Without this, saving a form would drop a link to one. */
export function withCurrent(options: Option[], id: string | null): Option[] {
  return id && !options.some((o) => o.id === id) ? [...options, { id, title: "Current link (finished)" }] : options;
}
