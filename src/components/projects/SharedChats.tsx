"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useChat } from "@/components/chat/ChatProvider";
import { deleteThreadAction } from "@/server/chat/actions";

export function SharedChats({ chats }: { chats: { id: string; title: string }[] }) {
  const { openThread } = useChat();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="w-full basis-full space-y-1">
      <p className="text-xs text-text-muted">Hiding applies from now on. These chats already received this content:</p>
      <ul className="space-y-1">
        {chats.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 break-words text-sm">{c.title}</span>
            <Button size="sm" variant="outline" aria-label={`Open chat "${c.title}"`} onClick={() => openThread(c.id)}>
              Open
            </Button>
            <Button
              size="sm"
              variant="outline"
              aria-label={`Delete chat "${c.title}"`}
              disabled={pending}
              onClick={() => {
                if (!confirm("Delete this chat and its cards?")) return;
                start(async () => {
                  try {
                    await deleteThreadAction(c.id);
                    setError(null);
                    router.refresh();
                  } catch {
                    setError("Could not delete. Try again.");
                  }
                });
              }}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
