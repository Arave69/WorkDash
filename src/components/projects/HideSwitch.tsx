"use client";

import { useState, useTransition } from "react";
import { EyeOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SharedChats } from "@/components/projects/SharedChats";
import { updateProjectAction, updateSnippetAction } from "@/server/projects/actions";

type Target = { kind: "project" | "snippet"; id: string; hidden: boolean };

export function HideSwitch({
  target,
  reason,
  chats,
  indexNote,
}: {
  target: Target;
  reason?: string;
  chats?: { id: string; title: string }[];
  indexNote?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hidden = target.hidden; // server state only, never optimistic
  return (
    <>
      <Button
        size="sm"
        variant={hidden ? "default" : "outline"}
        aria-pressed={hidden}
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              const patch = { hiddenFromClaude: !hidden };
              await (target.kind === "project" ? updateProjectAction(target.id, patch) : updateSnippetAction(target.id, patch));
              setError(null);
            } catch {
              setError("Could not change. Try again.");
            }
          })
        }
      >
        <EyeOffIcon aria-hidden="true" />
        {hidden ? "Hidden from Claude" : "Hide from Claude"}
      </Button>
      {reason && !hidden && <p className="text-xs text-text-muted">{reason}</p>}
      {hidden && indexNote && (
        <p className="w-full basis-full text-xs text-text-muted">
          Chats from before you hid it may include its index line: name, tags and problem titles.
        </p>
      )}
      {hidden && chats && chats.length > 0 && <SharedChats chats={chats} />}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
