"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { keepFocus } from "./taskDialog";

type Section = React.RefObject<HTMLElement | null>;

/** In the page's flow below the header, so it covers neither the header nor the chat button. */
export function ReminderBanner({ ref, label, shown, children }: { ref: Section; label: string; shown: boolean; children: React.ReactNode }) {
  return (
    <section
      ref={ref}
      aria-label={shown ? label : undefined}
      className={cn("sticky top-3 z-20 mx-4 md:mx-6", shown && "hud-overlay mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3")}
    >
      {children}
    </section>
  );
}

/** `taskId` is empty when the reminder is not about a task. */
export function BannerActions({ taskId, section, busy, children }: { taskId: string; section: Section; busy?: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  // Runs just before the buttons leave the page, whatever the reason: this tab, another tab or the server.
  useLayoutEffect(() => {
    const [el, reminder] = [box.current, section.current];
    return () => {
      if (el?.contains(document.activeElement)) keepFocus(taskId, null, reminder);
    };
  }, [taskId, section]);
  return (
    <div ref={box} className={cn("touch-targets flex flex-wrap gap-2", busy && "opacity-60")}>
      {children}
    </div>
  );
}
