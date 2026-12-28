import { readStored, useStored, writeStored } from "@/components/chat/useStored";
import { addKey, dayPrompt, parseKeys, promptKey, timeOr, type DayPrompt, type DayState } from "@/lib/remind";
import { nudgeFor, parseNudge, shouldNotify, type NudgeState, type Running } from "@/lib/timer";

export const NUDGE_KEY = "cc-timer-nudge";
export const REMIND_KEY = "cc-remind-timer";
export const NOTIFY_KEY = "cc-notify";
export const SKIPPED_KEY = "cc-day-skipped";
export const NOTIFIED_KEY = "cc-day-notified";

/** The storage keys of each switch and its time, and the default time. */
export const DAY_REMINDERS = {
  plan: { on: "cc-remind-plan", at: "cc-remind-plan-at", time: "09:00" },
  wrap: { on: "cc-remind-wrap", at: "cc-remind-wrap-at", time: "17:30" },
};

function save(r: Running, change: Partial<NudgeState>) {
  writeStored(NUDGE_KEY, JSON.stringify({ ...nudgeFor(r, parseNudge(readStored(NUDGE_KEY))), ...change }));
}

/** "Keep going": every tab stops asking about this timer for an hour. */
export function answerNudge(r: Running) {
  save(r, { answeredAt: Date.now() });
}

/** Sends a Windows notification. `claim` runs while no other tab can send one: it saves that this one is sent and gives its text, or null when it is not due. The text never names a task: Windows can show it on the lock screen. */
async function send(lockName: string, claim: () => string | null): Promise<void> {
  if (readStored(NOTIFY_KEY) !== "on") return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // Without locks every open tab would send its own, so then none does.
    await navigator.locks?.request(lockName, { ifAvailable: true }, (lock) => {
      const body = lock && claim();
      if (!body) return;
      const n = new Notification("Command Center", { body });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    });
  } catch {
    // Some browsers have the API but refuse to use it. The banner still shows.
  }
}

/** Notifies about the running timer when it is due. */
export async function notifyOnce(r: Running): Promise<void> {
  if (readStored(REMIND_KEY) === "off") return;
  await send("cc-nudge", () => {
    const now = Date.now();
    if (!shouldNotify(r, parseNudge(readStored(NUDGE_KEY)), now)) return null;
    save(r, { notifiedAt: now });
    return "Still working on your task? The timer is running.";
  });
}

const DAY_LOCK = "cc-day";

/** Call only while holding `DAY_LOCK`: another tab may be adding its own key. */
function remember(list: string, p: DayPrompt) {
  writeStored(list, JSON.stringify(addKey(parseKeys(readStored(list)), promptKey(p))));
}

/** The time of a reminder, or null when it is off. */
const timeOf = (kind: DayPrompt["kind"], on: string | null, at: string | null) => (on === "off" ? null : timeOr(at, DAY_REMINDERS[kind].time));

const readTime = (kind: DayPrompt["kind"]) => timeOf(kind, readStored(DAY_REMINDERS[kind].on), readStored(DAY_REMINDERS[kind].at));

export function useDayTime(kind: DayPrompt["kind"]): string | null {
  const [on] = useStored(DAY_REMINDERS[kind].on, "on");
  const [at] = useStored(DAY_REMINDERS[kind].at, "");
  return timeOf(kind, on, at);
}

/** Notifies about today's plan and today's wrap-up, once each. */
export async function notifyDayOnce(s: DayState): Promise<void> {
  await send(DAY_LOCK, () => {
    const p = dayPrompt(s, { plan: readTime("plan"), wrap: readTime("wrap") }, Date.now(), parseKeys(readStored(SKIPPED_KEY)));
    if (!p?.notify || parseKeys(readStored(NOTIFIED_KEY)).includes(promptKey(p))) return null;
    remember(NOTIFIED_KEY, p);
    return p.kind === "plan" ? "Time to plan your day." : "Time to wrap up your day.";
  });
}

/** "Not now": no tab asks this again. */
export async function skipDay(p: DayPrompt): Promise<void> {
  try {
    await navigator.locks.request(DAY_LOCK, () => remember(SKIPPED_KEY, p));
  } catch {
    // No locks in this browser.
    remember(SKIPPED_KEY, p);
  }
}
