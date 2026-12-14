"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useChat } from "@/components/chat/ChatProvider";

const DEFAULT_QUESTION = {
  project: "What should I reuse from this for a new project?",
  snippet: "How do I adapt this for a new project?",
} as const;

/** Ids and the visible flag only: the server builds the content and re-checks visibility on send. */
export function AskClaudeButton({ target, visible }: { target: { kind: "project" | "snippet"; id: string }; visible: boolean }) {
  const { ask } = useChat();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState<string>(DEFAULT_QUESTION[target.kind]);

  if (!visible) {
    return (
      <span title="Hidden from Claude">
        <Button size="sm" variant="outline" disabled>
          Ask Claude
        </Button>
      </span>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Ask Claude
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ask Claude</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = question.trim();
            if (!q) return;
            ask(q, "advice", { kind: target.kind === "project" ? "project.ask" : "snippet.ask", id: target.id });
            setOpen(false);
          }}
          className="grid gap-3"
        >
          <Label className="grid gap-1 text-xs text-text-muted">
            Your question
            <Textarea value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} rows={4} />
          </Label>
          <DialogFooter>
            <Button type="submit" disabled={!question.trim()}>
              Send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
