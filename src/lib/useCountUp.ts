"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { easeOutCubic } from "./hud";

const Q = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(Q);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** Client-only. Returns target at once; on mount animates 0→target unless reduced motion. */
export function useCountUp(target: number, ms = 1200): number {
  const [value, setValue] = useState(target);
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(Q).matches, () => false);
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setValue(Math.round(target * easeOutCubic(t)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, reduced]);
  return reduced ? target : value;
}
