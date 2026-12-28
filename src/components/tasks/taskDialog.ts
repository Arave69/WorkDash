import type { TaskView } from "@/server/tasks/view";
import type { Option } from "./TaskEditDialog";

// Which task dialog is open. Outside the rows: a save can move a row to another list, which would close a dialog inside it.
type Request = { task: TaskView; opener: HTMLElement | null } & (
  | { kind: "edit"; goals: Option[]; planItems: Option[]; projects: Option[] }
  | { kind: "time"; day?: string; onSaved?: () => void }
  | { kind: "duration" }
  | { kind: "day" }
  | { kind: "note"; day: string; projects: Option[] }
);
export type TaskDialog = Request & { seq: number; open: boolean };

let current: TaskDialog | null = null;
let seq = 0;
const watchers = new Set<() => void>();

function set(next: TaskDialog | null) {
  current = next;
  watchers.forEach((w) => w());
}
export function watchTaskDialog(w: () => void) {
  watchers.add(w);
  return () => void watchers.delete(w);
}
export const getTaskDialog = () => current;
export function openTaskDialog(request: Request) {
  set({ ...request, seq: ++seq, open: true });
}
export function closeTaskDialog(which: number) {
  if (current?.seq === which) set({ ...current, open: false });
}

let stopWatching = () => {};

/** For a page change: the dialog and any pending focus move belong to the page that was left. */
export function clearTaskDialog() {
  stopWatching();
  if (current) set(null);
}

/**
 * Gives focus a home when it has none: the opener, else the task's "…" button, else the page's heading.
 * Watches for a while, because a save can move or remove the row at a moment the caller cannot know.
 * The page does not scroll: the owner stays where they were working.
 * `reminder` is a reminder banner, which shows on every page: its own link comes before the row.
 */
export function keepFocus(taskId: string, opener?: HTMLElement | null, reminder?: HTMLElement | null) {
  stopWatching();
  const place = () => {
    if (document.activeElement !== document.body) return;
    const more = document.querySelector<HTMLElement>(`[data-task-more="${CSS.escape(taskId)}"]`);
    for (const el of [opener, reminder?.querySelector("a"), more, document.querySelector<HTMLElement>("main h1"), document.querySelector("main")]) {
      if (!el?.isConnected) continue;
      if (el.matches("h1, main")) el.tabIndex = -1;
      el.focus({ preventScroll: true });
      if (document.activeElement === el) return;
    }
  };
  const page = new MutationObserver(place);
  // The owner's next click or key press ends it.
  const stop = () => {
    page.disconnect();
    clearTimeout(timer);
    removeEventListener("pointerdown", stop, true);
    removeEventListener("keydown", stop, true);
  };
  const timer = setTimeout(stop, 5000);
  stopWatching = stop;
  addEventListener("pointerdown", stop, true);
  addEventListener("keydown", stop, true);
  page.observe(document.body, { childList: true, subtree: true });
  place();
}
