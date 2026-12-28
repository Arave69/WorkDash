"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { stepError } from "@/components/tasks/stepError";
import { keepFocus } from "@/components/tasks/taskDialog";
import { Button } from "@/components/ui/button";
import { startDayAction } from "@/server/day/actions";

export function StartDayButton({ day }: { day: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const button = useRef<HTMLButtonElement>(null);

  function startDay() {
    if (pending) return;
    start(async () => {
      const message = await stepError(startDayAction(day));
      setError(message);
      if (message !== null) return;
      router.replace("/");
      // The change of address ends any pending keepFocus, so let go of the button now and have it act at once.
      button.current?.blur();
      keepFocus("");
    });
  }

  return (
    <div className="touch-targets flex flex-wrap items-center justify-end gap-3">
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <Button ref={button} type="button" className="aria-disabled:opacity-50" aria-disabled={pending} onClick={startDay}>
        Start my day
      </Button>
    </div>
  );
}

/** Opens the plan again once the day has one. */
export function PlanLink() {
  return (
    <div className="touch-targets">
      <Link href="/?plan=1#plan" className="inline-flex items-center justify-center text-xs text-text-muted underline-offset-2 hover:text-brand hover:underline pointer-coarse:min-w-11">
        Plan
      </Link>
    </div>
  );
}
