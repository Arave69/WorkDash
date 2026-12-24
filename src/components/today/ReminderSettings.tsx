"use client";

import { useSyncExternalStore } from "react";
import { BellIcon } from "lucide-react";
import { useStored } from "@/components/chat/useStored";
import { NOTIFY_KEY, REMIND_KEY } from "@/components/tasks/nudge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

const readPermission = () => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

/** Also notices when the owner changes the permission in the browser's own settings. */
function watchPermission(cb: () => void) {
  const stop = new AbortController();
  navigator.permissions?.query({ name: "notifications" }).then(
    (status) => status.addEventListener("change", cb, { signal: stop.signal }),
    () => {},
  );
  window.addEventListener("focus", cb, { signal: stop.signal });
  return () => stop.abort();
}

const NOTIFY_TEXT = {
  unsupported: "This browser cannot show notifications.",
  denied: "Your browser blocks notifications for this site. Allow them in the site settings, next to the address.",
  on: "Windows notifications are on. They never show a task title.",
  off: "They also show while you work in another window, and never show a task title.",
};

export function ReminderSettings() {
  const [timer, setTimer] = useStored(REMIND_KEY, "on");
  const [notify, setNotify] = useStored(NOTIFY_KEY, "off");
  const permission = useSyncExternalStore(watchPermission, readPermission, () => "default");
  const asks = timer !== "off";
  const notifies = notify === "on" && permission === "granted";
  const text = permission === "unsupported" || permission === "denied" ? permission : notifies ? "on" : "off";

  async function toggleNotify() {
    if (notifies) return setNotify("off");
    const answer = await Notification.requestPermission().catch(() => "denied");
    setNotify(answer === "granted" ? "on" : "off");
  }

  return (
    <Dialog>
      <div className="hud-strip touch-targets flex shrink-0 items-center px-2">
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost">
            <BellIcon aria-hidden="true" />
            <span className="max-sm:sr-only">Reminders</span>
          </Button>
        </DialogTrigger>
      </div>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reminders</DialogTitle>
        </DialogHeader>
        <div className="touch-targets grid gap-2">
          <button
            type="button"
            aria-pressed={asks}
            onClick={() => setTimer(asks ? "off" : "on")}
            className="flex min-h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Still working?
            <span aria-hidden="true" className={cn("ml-auto flex h-4 w-7 shrink-0 items-center rounded-full border p-0.5", asks ? "border-brand bg-brand/20" : "border-border-strong")}>
              <span className={cn("size-2.5 rounded-full transition-transform duration-200", asks ? "translate-x-3 bg-brand" : "bg-text-muted")} />
            </span>
          </button>
          {permission !== "unsupported" && (
            <Button type="button" variant="secondary" onClick={() => void toggleNotify()}>
              {notifies ? "Turn off Windows notifications" : "Turn on Windows notifications"}
            </Button>
          )}
          <p role="status" className="text-xs text-text-muted">
            {NOTIFY_TEXT[text]}
          </p>
        </div>
        <DialogDescription className="text-xs">If reminders stop, add this site to your browser&rsquo;s list of sites that never sleep.</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}
