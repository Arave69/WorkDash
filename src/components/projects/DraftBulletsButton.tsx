"use client";

import { Button } from "@/components/ui/button";
import { useChat } from "@/components/chat/ChatProvider";

/** Rendered by the server page only for visible projects; a hidden project's prompt never reaches the client. */
export function DraftBulletsButton({ prompt }: { prompt: string }) {
  const { ask } = useChat();
  return (
    <Button size="sm" variant="outline" onClick={() => ask(prompt, "advice")}>
      Draft resume bullets with Claude
    </Button>
  );
}
