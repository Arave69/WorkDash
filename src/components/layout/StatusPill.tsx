"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Status = { installed: boolean; lastRun: { ok: boolean; at: number | null; error?: string } };

/** Local Claude CLI status, refreshed every minute and after each Claude run. */
export function useClaudeStatus() {
  const [s, setS] = useState<Status | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/claude/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => alive && setS(j))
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
  };
}

export function StatusPill({ className }: { className?: string }) {
  const c = useClaudeStatus();
  return (
    <span title={c.title} className={cn("flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs whitespace-nowrap text-text-muted", className)}>
      <span className={cn("size-2 rounded-full", c.dot, c.ok && "animate-ping-dot shadow-glow")} />
      {c.label}
    </span>
  );
}
