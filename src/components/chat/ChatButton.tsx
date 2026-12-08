"use client";

import { MessageSquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChat } from "./ChatProvider";

export function ChatButton() {
  const { toggle } = useChat();
  return (
    <Button variant="outline" size="sm" onClick={toggle} title="Toggle chat (Ctrl+J)">
      <MessageSquareIcon aria-hidden="true" />
      Chat
    </Button>
  );
}
