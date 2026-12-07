"use client";

import { useEffect, useRef, useState } from "react";

export type UndoState = "idle" | "armed" | "done";

/**
 * Delay a destructive action so it can be undone. `arm()` starts a `ms` countdown, then
 * `commit` runs. It also runs if the component unmounts or the page is hidden first, so
 * leaving the page never silently cancels the action. `undo()` cancels it while armed, and
 * `restored` turns true so the caller can autoFocus the control that comes back.
 * shortcut: closing the browser within the window keeps the item, which errs on the safe side.
 */
export function useUndoable(commit: () => Promise<unknown>, ms = 5000) {
  const [state, setState] = useState<UndoState>("idle");
  const [restored, setRestored] = useState(false);
  const commitRef = useRef(commit);
  const stateRef = useRef(state);
  useEffect(() => {
    commitRef.current = commit;
    stateRef.current = state;
  });

  useEffect(() => {
    if (state !== "armed") return;
    const fire = () => {
      setState("done");
      // On failure the item comes back instead of staying hidden.
      commitRef.current().catch(() => setState("idle"));
    };
    const timer = setTimeout(fire, ms);
    window.addEventListener("pagehide", fire);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", fire);
    };
  }, [state, ms]);

  // Unmounting while armed (e.g. navigating away) commits instead of cancelling.
  useEffect(
    () => () => {
      if (stateRef.current === "armed") void commitRef.current().catch(() => {});
    },
    [],
  );

  return {
    state,
    restored,
    arm: () => {
      setRestored(false);
      setState("armed");
    },
    undo: () => {
      setRestored(true);
      setState("idle");
    },
  };
}
