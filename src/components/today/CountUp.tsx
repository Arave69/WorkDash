"use client";

import { useEffect, useRef } from "react";
import { fmtMin } from "@/lib/format";

const show = (n: number, format: "int" | "min") => (format === "min" ? fmtMin(n) : String(n));

/** A number that counts up from 0 on the first visit of a session. Screen readers only get the final value. */
export function CountUp({ value, format = "int" }: { value: number; format?: "int" | "min" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = show(value, format);

  useEffect(() => {
    const el = ref.current!;
    // Write to the one text node React rendered, so counting never re-renders and React's next update still lands.
    const node = el.firstChild!;
    const html = document.documentElement;
    const still =
      html.hasAttribute("data-booted") ||
      html.dataset.motion === "reduced" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) {
      node.nodeValue = text;
      el.dataset.ready = "";
      return;
    }
    node.nodeValue = show(0, format);
    el.dataset.ready = "";
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      // The frame timestamp can be a little before `start`, so clamp at 0 too.
      const t = Math.min(Math.max((now - start) / 900, 0), 1);
      node.nodeValue = show(Math.round(value * (1 - (1 - t) ** 3)), format);
      if (t < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [value, format, text]);

  return (
    <>
      <span ref={ref} aria-hidden="true" className="count-up">
        {text}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}
