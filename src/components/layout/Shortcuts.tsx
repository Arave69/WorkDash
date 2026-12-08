"use client";

import { Fragment, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SHORTCUTS, shortcutFor } from "@/lib/shortcuts";

/** Task rows mark themselves with data-task-row and their checkbox with data-task-toggle. */
function moveFocus(step: 1 | -1) {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-task-row]")];
  if (rows.length === 0) return false;
  const current = rows.findIndex((r) => r.contains(document.activeElement));
  const i = current < 0 ? (step === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, current + step));
  const toggle = rows[i].querySelector<HTMLElement>("[data-task-toggle]");
  toggle?.focus();
  toggle?.scrollIntoView({ block: "nearest" });
  return true;
}

function runShortcut(e: KeyboardEvent, showHelp: () => void): boolean {
  const action = shortcutFor({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, target: e.target as HTMLElement | null });
  if (!action) return false;
  if (action === "leaveQuickAdd") {
    (e.target as HTMLElement).blur();
    return true;
  }
  // An open dialog or menu owns the keyboard.
  if (document.querySelector('[role="dialog"], [role="menu"]')) return false;
  switch (action) {
    case "help":
      showHelp();
      return true;
    case "quickAdd": {
      const input = document.querySelector<HTMLInputElement>("[data-quick-add]");
      input?.focus();
      return input != null;
    }
    case "next":
      return moveFocus(1);
    case "prev":
      return moveFocus(-1);
    case "toggleDone": {
      const row = document.activeElement?.closest("[data-task-row]");
      const toggle = row?.querySelector<HTMLElement>("[data-task-toggle]");
      toggle?.click();
      return toggle != null;
    }
  }
}

/** Global single-key shortcuts, plus the "?" button and cheat sheet in the header. */
export function Shortcuts() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && runShortcut(e, () => setOpen(true))) e.preventDefault();
    };
    // The Ctrl+K palette opens this sheet with an event, so neither owns the other's state.
    const show = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("cc-show-shortcuts", show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("cc-show-shortcuts", show);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="sm" aria-label="Keyboard shortcuts" aria-keyshortcuts="?" onClick={() => setOpen(true)} className="hidden md:inline-flex">
        ?
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          {SHORTCUTS.map((s) => (
            <Fragment key={s.label}>
              <dt className="flex gap-1">
                {s.keys.map((k) => (
                  <kbd key={k} className="min-w-6 rounded-md border border-border-strong bg-surface-2 px-1.5 py-0.5 text-center font-mono text-xs">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-text-muted">{s.label}</dd>
            </Fragment>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
