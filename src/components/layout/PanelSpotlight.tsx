"use client";

import { useEffect } from "react";

/** Feeds the pointer position to the panel under it as --mx/--my, which globals.css turns into a soft light. */
export function PanelSpotlight() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let lit: HTMLElement | null = null;
    let frame = 0;
    const clear = (el: HTMLElement) => {
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    };
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const panel = (e.target as Element | null)?.closest?.<HTMLElement>(".hud-panel") ?? null;
        if (lit && lit !== panel) clear(lit);
        lit = panel;
        if (!panel) return;
        const r = panel.getBoundingClientRect();
        panel.style.setProperty("--mx", `${e.clientX - r.left}px`);
        panel.style.setProperty("--my", `${e.clientY - r.top}px`);
      });
    };
    const onLeave = () => {
      if (lit) clear(lit);
      lit = null;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);
  return null;
}
