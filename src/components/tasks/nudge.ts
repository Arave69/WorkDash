import { readStored, writeStored } from "@/components/chat/useStored";
import { nudgeFor, parseNudge, shouldNotify, type NudgeState, type Running } from "@/lib/timer";

export const NUDGE_KEY = "cc-timer-nudge";
export const REMIND_KEY = "cc-remind-timer";
export const NOTIFY_KEY = "cc-notify";

function save(r: Running, change: Partial<NudgeState>) {
  writeStored(NUDGE_KEY, JSON.stringify({ ...nudgeFor(r, parseNudge(readStored(NUDGE_KEY))), ...change }));
}

/** "Keep going": every tab stops asking about this timer for an hour. */
export function answerNudge(r: Running) {
  save(r, { answeredAt: Date.now() });
}

/** Sends the Windows notification when it is due. The text never names the task: Windows can show it on the lock screen. */
export async function notifyOnce(r: Running): Promise<void> {
  if (readStored(REMIND_KEY) === "off" || readStored(NOTIFY_KEY) !== "on") return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // Without locks every open tab would send its own, so then none does.
    await navigator.locks?.request("cc-nudge", { ifAvailable: true }, (lock) => {
      const now = Date.now();
      if (!lock || !shouldNotify(r, parseNudge(readStored(NUDGE_KEY)), now)) return;
      save(r, { notifiedAt: now });
      const n = new Notification("Command Center", { body: "Still working on your task? The timer is running." });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    });
  } catch {
    // Some browsers have the API but refuse to use it. The banner still shows.
  }
}
