"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BellIcon } from "lucide-react";
import { useStored } from "@/components/chat/useStored";
import { DAY_REMINDERS, NOTIFY_KEY, REMIND_KEY } from "@/components/tasks/nudge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { timeOr } from "@/lib/remind";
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

/** `name` is the storage key. */
function Switch({ label, name }: { label: string; name: string }) {
  const [value, setValue] = useStored(name, "on");
  const on = value !== "off";
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => setValue(on ? "off" : "on")}
      className="flex min-h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {label}
      <span aria-hidden="true" className={cn("ml-auto flex h-4 w-7 shrink-0 items-center rounded-full border p-0.5", on ? "border-brand bg-brand/20" : "border-border-strong")}>
        <span className={cn("size-2.5 rounded-full transition-transform duration-200", on ? "translate-x-3 bg-brand" : "bg-text-muted")} />
      </span>
    </button>
  );
}

function DayReminder({ label, on, at, time }: { label: string; on: string; at: string; time: string }) {
  const [value, setValue] = useStored(at, time);
  const [typed, setTyped] = useState<string | null>(null);
  // The same as `typed`, for the moment the field leaves the page. Null: nothing to save.
  const unsaved = useRef<string | null>(null);

  function type(v: string) {
    unsaved.current = v;
    setTyped(v);
  }
  // Not on every change: typing 18:00 passes through 01:00, and a reminder would act on it.
  const save = useCallback(() => {
    if (unsaved.current === null) return;
    setValue(timeOr(unsaved.current, time));
    unsaved.current = null;
    setTyped(null);
  }, [setValue, time]);
  // Closing the dialog with Escape may not blur the field first.
  useEffect(() => save, [save]);

  return (
    <div className="flex items-center gap-2">
      <Switch label={label} name={on} />
      <Input type="time" aria-label={`Time for “${label}”`} value={typed ?? timeOr(value, time)} onChange={(e) => type(e.target.value)} onBlur={save} className="w-32 shrink-0" />
    </div>
  );
}

export function ReminderSettings() {
  const [notify, setNotify] = useStored(NOTIFY_KEY, "off");
  const permission = useSyncExternalStore(watchPermission, readPermission, () => "default");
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
          <Switch label="Still working?" name={REMIND_KEY} />
          <DayReminder label="Plan your day" {...DAY_REMINDERS.plan} />
          <DayReminder label="Wrap up" {...DAY_REMINDERS.wrap} />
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
