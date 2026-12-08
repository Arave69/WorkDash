export type ShortcutAction = "quickAdd" | "next" | "prev" | "toggleDone" | "help" | "leaveQuickAdd";

/** The parts of a KeyboardEvent this needs, so it can be tested without a DOM. */
export type KeyLike = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: { tagName?: string; isContentEditable?: boolean; dataset?: Record<string, string | undefined> } | null;
};

/** Shown in the cheat sheet, in this order. Ctrl+J (chat) lives in ChatProvider, Ctrl+K in CommandPalette. */
export const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Go to a page or action" },
  { keys: ["/"], label: "Add a task" },
  { keys: ["j"], label: "Next task" },
  { keys: ["k"], label: "Previous task" },
  { keys: ["x"], label: "Mark the selected task done or not done" },
  { keys: ["Esc"], label: "Leave the add-task box, close a dialog" },
  { keys: ["Ctrl", "J"], label: "Open or close chat" },
  { keys: ["?"], label: "Show these shortcuts" },
];

const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/** Single keys only act outside text fields, so typing "j" or "/" in a field stays typing. */
export function shortcutFor(e: KeyLike): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const t = e.target;
  if (t && (TYPING.has(t.tagName ?? "") || t.isContentEditable)) {
    return e.key === "Escape" && t.dataset?.quickAdd !== undefined ? "leaveQuickAdd" : null;
  }
  switch (e.key) {
    case "/":
      return "quickAdd";
    case "j":
      return "next";
    case "k":
      return "prev";
    case "x":
      return "toggleDone";
    case "?":
      return "help";
    default:
      return null;
  }
}
