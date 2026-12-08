"use client";

import { useSlidingPill } from "@/lib/useSlidingPill";
import { cn } from "@/lib/utils";

/** Segmented filter tabs: links styled with navTabCls, the current one marked aria-current, a pill sliding under it. */
export function PillNav({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const { track, pill } = useSlidingPill<HTMLElement>();
  return (
    <nav
      ref={track}
      aria-label={label}
      className={cn(
        "pill-track touch-targets flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full border border-border bg-black/25 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)] [scrollbar-width:none]",
        className,
      )}
    >
      <span ref={pill} aria-hidden="true" className="pill rounded-full" />
      {children}
    </nav>
  );
}
