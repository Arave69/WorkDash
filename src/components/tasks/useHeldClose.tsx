import { useState } from "react";
import { createSaveHold } from "@/lib/saveHold";

/** For a dialog that saves: `hold` each save, and closing waits for it and stops when it is refused. */
export function useHeldClose(onOpenChange: (open: boolean) => void) {
  const [waiting, setWaiting] = useState(false);
  const [saves] = useState(() => createSaveHold(setWaiting));
  return {
    hold: saves.add,
    onOpenChange: (open: boolean) => {
      if (open) onOpenChange(true);
      else void saves.canClose().then((ok) => ok && onOpenChange(false));
    },
    contentProps: { onPointerDownCapture: saves.forget, onKeyDownCapture: saves.forget, onEscapeKeyDown: saves.forget, onChangeCapture: saves.cancel },
    // Always in the page, so that screen readers announce the change. Empty, it takes no room.
    status: (
      <p role="status" className="text-xs text-text-muted empty:absolute">
        {waiting ? "Saving…" : ""}
      </p>
    ),
  };
}
