"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Status = { installed: boolean; lastRun: { ok: boolean; at: number | null; error?: string } };

export function StatusPill() {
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
  const title = !s ? "Checking…" : !s.installed ? "claude CLI not found" : (s.lastRun.error ?? "Ready");
  return (
    <span title={title} className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs whitespace-nowrap text-text-muted">
      <span className={cn("size-2 rounded-full", s === null ? "bg-text-muted" : ok ? "animate-ping-dot bg-success shadow-glow" : "bg-danger")} />
      {s === null ? "Checking Claude…" : ok ? "Local Claude Connected" : "Local Claude Offline"}
    </span>
  );
}
