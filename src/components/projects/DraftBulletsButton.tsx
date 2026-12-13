"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useChat } from "@/components/chat/ChatProvider";
import { draftBulletsPromptAction } from "@/server/projects/actions";

/** Fetches the prompt at click time: the server returns null if the project was hidden after this page loaded. */
export function DraftBulletsButton({ projectId }: { projectId: string }) {
  const { ask } = useChat();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              const prompt = await draftBulletsPromptAction(projectId);
              if (prompt === null) return setError("This project is hidden from Claude.");
              setError(null);
              ask(prompt, "advice");
            } catch {
              setError("Could not draft bullets. Try again.");
            }
          })
        }
      >
        Draft resume bullets with Claude
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
