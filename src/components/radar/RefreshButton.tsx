"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RefreshButton() {
  const router = useRouter();
  const ctl = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function go() {
    ctl.current = new AbortController();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/radar/refresh", { method: "POST", signal: ctl.current.signal });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setMsg(j.error ?? `Refresh failed (${res.status})`);
      else {
        const parts = [`${j.added} new item${j.added === 1 ? "" : "s"}`];
        if (j.feedErrors) parts.push(`${j.feedErrors} feed${j.feedErrors === 1 ? "" : "s"} failed`);
        if (j.dropped) parts.push(`${j.dropped} dropped`);
        if (j.claudeError) parts.push(`Claude: ${j.claudeError}`);
        setMsg(parts.join(", "));
        router.refresh();
      }
    } catch (e) {
      setMsg(e instanceof DOMException && e.name === "AbortError" ? "Cancelled" : "Refresh failed");
    } finally {
      setBusy(false);
      window.dispatchEvent(new Event("cc-claude-ran"));
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={go} disabled={busy}>
        <RefreshCwIcon aria-hidden="true" className={busy ? "animate-spin" : undefined} />
        {busy ? "Refreshing…" : "Refresh Briefing"}
      </Button>
      {busy && (
        <Button variant="ghost" onClick={() => ctl.current?.abort()}>
          Cancel
        </Button>
      )}
      {msg && (
        <span role="status" className="text-sm text-text-muted">
          {msg}
        </span>
      )}
    </div>
  );
}
