"use client";

import { Badge } from "@/components/ui/badge";
import type { MessageView } from "@/server/chat/views";
import { cn } from "@/lib/utils";
import { Prose } from "@/components/Prose";
import { ApprovalCard } from "./ApprovalCard";

export function MessageList({
  messages,
  streaming,
  onResolved,
}: {
  messages: MessageView[];
  streaming: { mode: string; text: string } | null;
  onResolved: () => void;
}) {
  return (
    <div className="space-y-4">
      {messages.map((m) => (
        <div key={m.id} className={cn("space-y-2 text-sm", m.role === "user" && "ml-8")}>
          <div
            className={cn(
              "rounded-lg px-3 py-2",
              m.role === "user" ? "bg-surface-2" : "bg-surface",
              m.isError && "border border-danger/50 text-danger",
            )}
          >
            {m.role === "assistant" && m.mode === "research" && (
              <Badge variant="outline" className="mb-1">
                Research
              </Badge>
            )}
            <Prose text={m.content} clickable={m.mode === "research"} />
          </div>
          {m.cards.map((c) => (
            <ApprovalCard key={c.id} card={c} onResolved={onResolved} />
          ))}
          {m.invalidCount > 0 && (
            <p className="text-xs text-text-muted">
              {m.invalidCount} suggestion{m.invalidCount === 1 ? "" : "s"} could not be read
            </p>
          )}
        </div>
      ))}
      {streaming && (
        <div className="rounded-lg bg-surface px-3 py-2 text-sm">
          {streaming.mode === "research" && (
            <Badge variant="outline" className="mb-1">
              Research
            </Badge>
          )}
          <p className="whitespace-pre-wrap break-words">{streaming.text || "Thinking…"}</p>
        </div>
      )}
    </div>
  );
}
