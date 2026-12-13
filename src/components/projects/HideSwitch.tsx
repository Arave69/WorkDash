"use client";

import { useState, useTransition } from "react";
import { EyeOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateProjectAction } from "@/server/projects/actions";
import type { Project } from "@/server/db/schema";

export function HideSwitch({ project }: { project: Pick<Project, "id" | "hiddenFromClaude"> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hidden = project.hiddenFromClaude; // server state only, never optimistic
  return (
    <>
      <Button
        size="sm"
        variant={hidden ? "default" : "outline"}
        aria-pressed={hidden}
        aria-label="Hide from Claude"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              await updateProjectAction(project.id, { hiddenFromClaude: !hidden });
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
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
}
