"use client";

import { Button } from "@/components/ui/button";
import { useChat, type ShareTarget } from "@/components/chat/ChatProvider";

const HELPERS: { kind: ShareTarget["kind"]; label: string }[] = [
  { kind: "project.outcomes", label: "Draft outcomes" },
  { kind: "project.similar", label: "Find similar past problems" },
  { kind: "project.bullets", label: "Draft resume bullets" },
];

/** The server ignores the question for these; the label only keeps it non-empty. */
export function ProjectHelpers({ projectId, visible }: { projectId: string; visible: boolean }) {
  const { ask } = useChat();
  return (
    <>
      {HELPERS.map((h) => (
        // The span carries the tooltip: a disabled button may not show one.
        <span key={h.kind} title={visible ? undefined : "Hidden from Claude"}>
          <Button size="sm" variant="ghost" disabled={!visible} onClick={() => ask(h.label, "advice", { kind: h.kind, id: projectId })}>
            {h.label}
          </Button>
        </span>
      ))}
    </>
  );
}
