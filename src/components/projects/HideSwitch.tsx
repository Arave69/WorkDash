"use client";

import { useState, useTransition } from "react";
import { EyeOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateProjectAction, updateSnippetAction } from "@/server/projects/actions";

type Target = { kind: "project" | "snippet"; id: string; hidden: boolean };

export function HideSwitch({ target, reason }: { target: Target; reason?: string }) {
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
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
