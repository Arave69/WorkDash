"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useStored } from "@/components/chat/useStored";
import { skipDay, SKIPPED_KEY } from "@/components/tasks/nudge";
import { BannerActions, ReminderBanner } from "@/components/tasks/ReminderBanner";
import { Button } from "@/components/ui/button";
import { longDay } from "@/lib/format";
import { dayPrompt, parseKeys, promptKey, type DayState, type DayTimes } from "@/lib/remind";

type Props = {
  /** Null until the first answer. */
  state: DayState | null;
  times: DayTimes;
  now: number | null;
  /** True while the timer reminder takes this place. */
  hidden: boolean;
};

/** Asks to plan the day or to wrap it up. */
export function DayPrompt({ state, times, now, hidden }: Props) {
  const path = usePathname();
  const [skipped] = useStored(SKIPPED_KEY, "");
  const section = useRef<HTMLElement>(null);

  const found = state && now !== null ? dayPrompt(state, times, now, parseKeys(skipped)) : null;
  const page = found?.kind === "wrap" ? `/log/${found.day}` : "/";
  const p = hidden || path === page ? null : found;
  let text = "";
  if (p?.kind === "plan") text = "Plan your day?";
  // Without the year.
  else if (p) text = p.day === state?.today ? "Wrap up your day?" : `${longDay(p.day).slice(0, -5)} is not wrapped up.`;

  return (
    <ReminderBanner ref={section} label="Day reminder" shown={!!p}>
      {/* Always on the page, so that new text is announced. */}
      <p role="status" className="min-w-0 flex-1 basis-60 text-sm">
        {text}
      </p>
      {p && (
        <BannerActions key={promptKey(p)} taskId="" section={section}>
          <Button asChild size="sm">
            <Link href={p.kind === "plan" ? "/#plan" : page}>{p.kind === "plan" ? "Plan my day" : "Wrap up"}</Link>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void skipDay(p)}>
            Not now
          </Button>
        </BannerActions>
      )}
    </ReminderBanner>
  );
}
