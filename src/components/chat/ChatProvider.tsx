"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ClaudeMode } from "@/server/claude/protocol";

export type ShareTarget = { kind: "project.ask" | "project.outcomes" | "project.similar" | "project.bullets" | "snippet.ask"; id: string };
type AskHandler = (text: string, mode: ClaudeMode, share?: ShareTarget) => void;
type ChatCtx = {
  open: boolean;
  toggle(): void;
  setOpen(v: boolean): void;
  /** Open the panel and send `text` in a new thread. */
  ask(text: string, mode?: ClaudeMode, share?: ShareTarget): void;
  /** Open the panel on an existing thread. */
  openThread(id: string): void;
  setOpenThreadHandler(h: ((id: string) => void) | null): void;
  /** The panel registers how to start a new thread. */
  setAskHandler(h: AskHandler | null): void;
};

const Ctx = createContext<ChatCtx | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const handler = useRef<AskHandler | null>(null);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const openHandler = useRef<((id: string) => void) | null>(null);
  const ask = useCallback((text: string, mode: ClaudeMode = "advice", share?: ShareTarget) => {
    setOpen(true);
    handler.current?.(text, mode, share);
  }, []);
  const openThread = useCallback((id: string) => {
    setOpen(true);
    openHandler.current?.(id);
  }, []);
  const setOpenThreadHandler = useCallback((h: ((id: string) => void) | null) => {
    openHandler.current = h;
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

  return <Ctx.Provider value={{ open, toggle, setOpen, ask, openThread, setAskHandler, setOpenThreadHandler }}>{children}</Ctx.Provider>;
}

export function useChat(): ChatCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useChat must be used inside ChatProvider");
  return c;
}
