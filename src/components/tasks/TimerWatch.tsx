"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStored } from "@/components/chat/useStored";
import { Button } from "@/components/ui/button";
import { needsStopAnswer, nudgeDueAt, parseNudge, runningText, type Running } from "@/lib/timer";
import { cn } from "@/lib/utils";
import { stopAskedTimerAction } from "@/server/tasks/actions";
import { showAfterStop, stopText, useAfterStop } from "./AfterStop";
import { answerNudge, notifyOnce, NUDGE_KEY, REMIND_KEY } from "./nudge";
import { StopQuestion } from "./StopQuestion";
import { keepFocus } from "./taskDialog";

const CHECK_MS = 30_000;

/** Asks "Still working?" about a timer that may be forgotten. `renderedAt` changes with every task action, because each one renders the layout again, and that is when to check again. */
export function TimerWatch({ renderedAt }: { renderedAt: number }) {
  const [remind] = useStored(REMIND_KEY, "on");
  return remind === "off" ? null : <Watch renderedAt={renderedAt} />;
}

function Watch({ renderedAt }: { renderedAt: number }) {
  const path = usePathname();
  const router = useRouter();
  const [running, setRunning] = useState<Running | null>(null);
  // Null until the first check: the server cannot know the time in the browser.
  const [now, setNow] = useState<number | null>(null);
  const [nudge] = useStored(NUDGE_KEY, "");
  const [ask, setAsk] = useState<(Pick<Running, "id" | "title" | "startedAt"> & { opener: HTMLElement }) | null>(null);
  const [error, setError] = useState<{ startedAt: number; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [stoppedId, setStoppedId] = useState("");
  const [shownPath, setShownPath] = useState(path);
  const section = useRef<HTMLElement>(null);
  const request = useRef<AbortController>(null);
  const stopped = useAfterStop(stoppedId);

  // The dialog and the note about the last stop belong to the page they were opened on.
  if (shownPath !== path) {
    setShownPath(path);
    setAsk(null);
    setStoppedId("");
  }

  /** One request at a time: a new one replaces the one under way, which may be older than a timer action. */
  const check = useCallback(async () => {
    request.current?.abort();
    const { signal } = (request.current = new AbortController());
    try {
      const res = await fetch("/api/timer", { signal });
      const found: Running | null = res.ok ? (await res.json()).running : null;
      if (signal.aborted) return;
      if (res.ok || res.status === 401) setRunning(found);
      if (found) void notifyOnce(found);
    } catch {
      // The server cannot be reached: what was known is probably still true.
    }
    if (!signal.aborted) setNow(Date.now());
  }, []);

  useEffect(() => {
    // Not at once: when the reminder is switched off, this unmounts right after the page loads.
    const first = setTimeout(check);
    const every = setInterval(check, CHECK_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(every);
      document.removeEventListener("visibilitychange", onVisible);
      request.current?.abort();
    };
  }, [renderedAt, check]);

  const due = running && now !== null && now >= nudgeDueAt(running, parseNudge(nudge)) ? running : null;
  if (due && stoppedId) setStoppedId("");

  function closeAsk() {
    if (ask) keepFocus(ask.id, ask.opener, section.current);
    setAsk(null);
  }

  /** Stops the timer the owner was asked about. Returns the message to show when it was not stopped. */
  async function stop(timer: Pick<Running, "id" | "startedAt">, at: number | null): Promise<string | null> {
    setBusy(true);
    setError(null);
    const r = await stopAskedTimerAction(timer.id, { startedAt: timer.startedAt, at }).catch(() => null);
    setBusy(false);
    if (r?.ok) {
      closeAsk();
      setRunning(null);
      showAfterStop(r.task, at === null ? "skipped" : r.logged);
      // A row on this page asks "What did you finish?" itself.
      if (!document.querySelector(`[data-task-more="${CSS.escape(timer.id)}"]`)) setStoppedId(timer.id);
    }
    void check();
    if (r?.ok) return null;
    // The timer changed in another tab, so the rows on this page are out of date too.
    router.refresh();
    return r && "error" in r ? r.error : "That didn't save. Try again.";
  }

  function keepGoing(timer: Running) {
    setError(null);
    answerNudge(timer);
  }

  async function stopNow(e: React.MouseEvent<HTMLElement>, timer: Running) {
    if (busy) return;
    const at = Date.now();
    if (needsStopAnswer(timer.startedAt, at)) return setAsk({ ...timer, opener: e.currentTarget });
    const message = await stop(timer, at);
    if (message) setError({ startedAt: timer.startedAt, message });
  }

  // Today asks "What did you finish?" itself, with or without the row.
  const note = !due && path !== "/" ? stopped : undefined;
  let announce = "";
  if (due) announce = `Still working on “${due.title}”?`;
  else if (note) announce = Number(note.logged) > 0 && !note.edited ? `${stopText(note)} on “${note.task.title}”.` : `“${note.task.title}”: ${stopText(note)}.`;

  return (
    <>
      {/* In the page's flow below the header, so it covers neither the header nor the chat button. */}
      <section
        ref={section}
        aria-label={announce ? "Timer reminder" : undefined}
        className={cn("sticky top-3 z-20 mx-4 md:mx-6", announce && "hud-overlay mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3")}
      >
        <p className="min-w-0 flex-1 basis-60 text-sm wrap-anywhere">
          {/* Always on the page, so that new text is announced. The minutes stay outside: they would be read out each time. */}
          <span role="status">{announce}</span>
          {due && ` ${runningText(due, now!)}`}
        </p>
        {due && (
          <Actions key={due.id} taskId={due.id} section={section} busy={busy}>
            <Button size="sm" onClick={() => keepGoing(due)}>
              Keep going
            </Button>
            <Button size="sm" variant="secondary" aria-disabled={busy} onClick={(e) => void stopNow(e, due)}>
              Stop now
            </Button>
            <Button size="sm" variant="ghost" aria-disabled={busy} onClick={(e) => !busy && setAsk({ ...due, opener: e.currentTarget })}>
              I stopped earlier…
            </Button>
          </Actions>
        )}
        {note && (
          <Actions taskId={note.task.id} section={section}>
            <Button asChild size="sm" variant="link">
              <Link href="/">What did you finish?</Link>
            </Button>
            <Button size="sm" variant="ghost" aria-label="Dismiss this note" onClick={() => setStoppedId("")}>
              Dismiss
            </Button>
          </Actions>
        )}
        {due && error?.startedAt === due.startedAt && (
          <p role="alert" className="basis-full text-xs text-danger">
            {error.message}
          </p>
        )}
      </section>
      {ask && (
        <StopQuestion
          title={ask.title}
          startedAt={ask.startedAt}
          open
          // Closing while an answer is on its way would lose a refusal.
          onOpenChange={(o) => !o && !busy && closeAsk()}
          onAnswer={async (choice) => {
            const message = await stop(ask, choice.at);
            if (message) throw new Error(message);
          }}
        />
      )}
    </>
  );
}

function Actions({ taskId, section, busy, children }: { taskId: string; section: React.RefObject<HTMLElement | null>; busy?: boolean; children: React.ReactNode }) {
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
