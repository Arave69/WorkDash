"use client";

import { useCallback, useSyncExternalStore } from "react";

const EVENT = "cc-stored";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

/** A string kept in localStorage; the server render uses `fallback`. */
export function useStored(key: string, fallback: string): [string, (v: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) ?? fallback,
    () => fallback,
  );
  const set = useCallback(
    (v: string) => {
      localStorage.setItem(key, v);
      window.dispatchEvent(new Event(EVENT));
    },
    [key],
  );
  return [value, set];
}
