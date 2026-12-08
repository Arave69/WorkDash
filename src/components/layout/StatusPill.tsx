"use client";

import { useEffect, useState } from "react";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

type Status = { installed: boolean; lastRun: { ok: boolean; at: number | null; error?: string } };

/** Local Claude CLI status, refreshed every minute and after each Claude run. */
export function useClaudeStatus() {
  const [s, setS] = useState<Status | null>(null);
  const [now, setNow] = useState(0); // when `s` was fetched; "last run" is measured from it

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/claude/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!alive) return;
          setS(j);
          setNow(Date.now());
        })
        .catch(() => alive && setS(null));
    load();
    const id = setInterval(load, 60_000);
    window.addEventListener("cc-claude-ran", load);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("cc-claude-ran", load);
    };
  }, []);

  const ok = !!s?.installed && s.lastRun.ok;
  return {
    ok,
    checking: s === null,
    title: !s ? "Checking…" : !s.installed ? "claude CLI not found" : (s.lastRun.error ?? "Ready"),
    label: s === null ? "Checking Claude…" : ok ? "Local Claude Connected" : "Local Claude Offline",
    dot: s === null ? "bg-text-muted" : ok ? "bg-success" : "bg-danger",
    lastRun: s?.lastRun.at && now ? timeAgo(now - s.lastRun.at) : null,
  };
}

/** Live status in the header: tinted by state, with a pulse while connected and the last run on wide screens. */
export function StatusPill({ className }: { className?: string }) {
  const c = useClaudeStatus();
  return (
    <span
      title={c.title}
      className={cn(
        "flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs whitespace-nowrap transition-colors duration-300",
        c.checking ? "border-border bg-surface text-text-muted" : c.ok ? "border-success/30 bg-success/10 text-heading" : "border-danger/35 bg-danger/10 text-heading",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-2 rounded-full", c.dot, c.ok && "animate-ping-dot")} />
      {c.label}
      {c.lastRun && <span className="hidden text-text-muted lg:inline">· last run {c.lastRun}</span>}
    </span>
  );
}
