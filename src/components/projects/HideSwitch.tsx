"use client";

import { useTransition } from "react";
import { EyeOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updateProjectAction } from "@/server/projects/actions";
import type { Project } from "@/server/db/schema";

export function HideSwitch({ project }: { project: Pick<Project, "id" | "hiddenFromClaude"> }) {
  const [pending, start] = useTransition();
  const hidden = project.hiddenFromClaude;
  return (
    <Button
      size="sm"
      variant={hidden ? "default" : "outline"}
      aria-pressed={hidden}
      disabled={pending}
      onClick={() => start(() => updateProjectAction(project.id, { hiddenFromClaude: !hidden }))}
    >
      <EyeOffIcon aria-hidden="true" />
      Hide from Claude
    </Button>
  );
}
