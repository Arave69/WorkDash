"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { stepError } from "@/components/tasks/stepError";
import { Button } from "@/components/ui/button";
import { finishDayAction } from "@/server/day/actions";

/** `children` is the advice, which the page sends once the day is wrapped. */
export function FinishDay({ day, wrapped, children }: { day: string; wrapped: boolean; children: React.ReactNode }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const finished = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  // Only after the click: opening a wrapped day must not move focus.
  useEffect(() => {
    if (!wrapped || !finished.current) return;
    finished.current = false;
    // The advice heading, else the "Wrapped up" line above it. One selector list would take whichever comes first.
    const find = (selector: string) => box.current?.querySelector<HTMLElement>(selector);
    (find("h2") ?? find("p[tabindex]"))?.focus();
  }, [wrapped]);

  function finish() {
    if (pending) return;
    start(async () => {
      finished.current = true;
      const message = await stepError(finishDayAction(day));
      setError(message);
      if (message !== null) finished.current = false;
    });
  }

  return (
    <div ref={box} className="space-y-3">
      <div className="touch-targets flex flex-wrap items-center justify-end gap-3">
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        {wrapped ? (
          <p tabIndex={-1} className="text-sm text-success">
            Wrapped up
          </p>
        ) : (
          <Button type="button" className="aria-disabled:opacity-50" aria-disabled={pending} onClick={finish}>
            Finish wrap-up
          </Button>
        )}
      </div>
      {children}
    </div>
  );
}
