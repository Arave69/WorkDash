"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ClaudeMode } from "@/server/claude/protocol";

type AskHandler = (text: string, mode: ClaudeMode) => void;
type ChatCtx = {
  open: boolean;
  toggle(): void;
  setOpen(v: boolean): void;
  /** Open the panel and send `text` in a new thread. */
  ask(text: string, mode?: ClaudeMode): void;
  /** The panel registers how to start a new thread. */
  setAskHandler(h: AskHandler | null): void;
};

const Ctx = createContext<ChatCtx | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const handler = useRef<AskHandler | null>(null);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const ask = useCallback((text: string, mode: ClaudeMode = "advice") => {
    setOpen(true);
    handler.current?.(text, mode);
  }, []);
  const setAskHandler = useCallback((h: AskHandler | null) => {
    handler.current = h;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return <Ctx.Provider value={{ open, toggle, setOpen, ask, setAskHandler }}>{children}</Ctx.Provider>;
}

export function useChat(): ChatCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useChat must be used inside ChatProvider");
  return c;
}
