"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { GEMINI_PROMPT } from "@/lib/emailTasks";

export function GeminiPromptPanel() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (state === "failed") return area.current?.select();
    try {
      await navigator.clipboard.writeText(GEMINI_PROMPT);
      setState("copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="grid gap-2">
      <Button type="button" variant="ghost" size="sm" className="justify-self-start" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide Gemini prompt" : "Show Gemini prompt"}
      </Button>
      {open && (
        <>
          <Textarea ref={area} readOnly rows={8} value={GEMINI_PROMPT} aria-label="Gemini prompt" className="font-mono text-xs" />
          <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={copy}>
            {state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : "Copy prompt"}
          </Button>
          <span aria-live="polite" className="sr-only">
            {state === "copied" ? "Prompt copied" : ""}
          </span>
          <p className="text-xs text-text-muted">Tip: save this once as a Gem in Gemini, so you don&apos;t need to copy it again.</p>
        </>
      )}
    </div>
  );
}
