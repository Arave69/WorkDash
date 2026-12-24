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

// For a browser that refuses localStorage: the value then lasts as long as the page.
const memory = new Map<string, string>();

export function readStored(key: string): string | null {
  try {
    return memory.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
    memory.delete(key);
  } catch {
    memory.set(key, v);
  }
  window.dispatchEvent(new Event(EVENT));
}

/** A string kept in localStorage; the server render uses `fallback`. */
export function useStored(key: string, fallback: string): [string, (v: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readStored(key) ?? fallback,
    () => fallback,
  );
  const set = useCallback((v: string) => writeStored(key, v), [key]);
  return [value, set];
}
