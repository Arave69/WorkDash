"use client";

import { useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { klInput } from "@/lib/dates";
import { stopTimeFrom, type StopChoice } from "@/lib/timer";

type Props = {
  title: string;
  startedAt: number;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Rejects with the message to show when the answer is refused. */
  onAnswer: (stop: StopChoice) => Promise<void>;
  /** Takes focus on close when whatever opened the question is gone, such as a menu item. */
  returnTo?: RefObject<HTMLElement | null>;
};

const fmtStart = new Intl.DateTimeFormat("en-MY", {
  timeZone: "Asia/Kuala_Lumpur",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** Asked before a long or forgotten timer is saved. Closing it changes nothing. */
export function StopQuestion({ open, onOpenChange, returnTo, ...props }: Props) {
  const opener = useRef<HTMLElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onOpenAutoFocus={() => (opener.current = document.activeElement as HTMLElement)}
        // There is no trigger to return to. Focus that something else already took stays there.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (document.activeElement !== document.body) return;
          const el = opener.current;
          (el?.isConnected && el !== document.body ? el : returnTo?.current)?.focus();
        }}
      >
        <Question key={props.startedAt} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function Question({ title, startedAt, onAnswer }: Pick<Props, "title" | "startedAt" | "onAnswer">) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openedAt] = useState(() => Date.now());

  async function answer(at: number | null) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAnswer({ startedAt, at });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const at = stopTimeFrom(value, startedAt, Date.now());
    if (at === null) setError("Pick a time between the start and now.");
    else void answer(at);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>When did you stop?</DialogTitle>
        <DialogDescription className="wrap-anywhere">
          {title} · started {fmtStart.format(startedAt)}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-2">
        <Label className="grid gap-1 text-xs text-text-muted">
          Stopped at (Kuala Lumpur)
          <Input type="datetime-local" min={klInput(startedAt)} max={klInput(openedAt)} value={value} onChange={(e) => setValue(e.target.value)} />
        </Label>
        <Button type="submit">Use this time</Button>
      </form>
      <Button type="button" variant="secondary" onClick={() => void answer(Date.now())}>
        Just now
      </Button>
      <Button type="button" variant="ghost" onClick={() => void answer(null)}>
        Don&rsquo;t log this time
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
