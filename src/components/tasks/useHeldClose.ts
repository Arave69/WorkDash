import { useState } from "react";
import { createSaveHold } from "@/lib/saveHold";

/** For a dialog that saves: `hold` each save, and closing waits for it and stops when it is refused. */
export function useHeldClose(onOpenChange: (open: boolean) => void) {
  const [saves] = useState(createSaveHold);
  return {
    hold: saves.add,
    onOpenChange: (open: boolean) => {
      if (open) onOpenChange(true);
      else void saves.canClose().then((ok) => ok && onOpenChange(false));
    },
    contentProps: { onPointerDownCapture: saves.forget, onKeyDownCapture: saves.forget, onEscapeKeyDown: saves.forget },
  };
}
