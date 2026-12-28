"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CardView } from "@/server/chat/views";
import { cn } from "@/lib/utils";

const STATE_LABEL = { accepted: "Accepted", dismissed: "Dismissed", failed: "Failed" } as const;

export function ApprovalCard({ card, onResolved }: { card: CardView; onResolved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function resolve(action: "accept" | "dismiss") {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/suggestions/${card.id}/${action}`, { method: "POST" });
      if (!res.ok) setErr(res.status === 401 ? "Session ended. Sign in again." : `Request failed (${res.status})`);
      else {
        const result = await res.json();
        if (result.status === "blocked") setErr(result.error);
      }
    } catch {
      setErr("Network error");
    } finally {
      setBusy(false);
      onResolved();
    }
  }

  return (
    <div
      className={cn(
        "space-y-2 rounded-md border border-border bg-surface-2/60 p-3 text-sm",
        card.status === "accepted" && "border-success/50",
        card.status === "failed" && "border-danger/50",
        card.status === "dismissed" && "opacity-60",
      )}
    >
      <p className="font-medium">{card.title}</p>
      {card.lines.length > 0 && (
        <ul className="space-y-0.5 text-text-muted">
          {card.lines.map((l, i) => (
            <li key={i} className="whitespace-pre-wrap">
              {l}
            </li>
          ))}
        </ul>
      )}
      {card.status === "pending" ? (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => resolve("accept")}>
            Accept
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => resolve("dismiss")}>
            Dismiss
          </Button>
        </div>
      ) : (
        <p className={cn("text-xs", card.status === "accepted" && "text-success", card.status === "failed" && "text-danger")}>
          {STATE_LABEL[card.status]}
          {card.error ? `: ${card.error}` : ""}
        </p>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
    </div>
  );
}
