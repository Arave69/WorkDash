"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ClaudeMode } from "@/server/claude/protocol";
import { deleteThreadAction, getThreadAction, listThreadsAction } from "@/server/chat/actions";
import type { MessageView, ThreadSummary } from "@/server/chat/views";
import { cn } from "@/lib/utils";
import { useChat } from "./ChatProvider";
import { MessageList } from "./MessageList";

type Streaming = { mode: ClaudeMode; text: string; user: string };

export function ChatPanel() {
  const { open, setOpen, setAskHandler } = useChat();
  const router = useRouter();
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [research, setResearch] = useState(false);
  const [streaming, setStreaming] = useState<Streaming | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(() => listThreadsAction().then(setThreads), []);
  const loadThread = useCallback((id: string | null) => (id ? getThreadAction(id).then(setMessages) : setMessages([])), []);

  useEffect(() => {
    if (open) loadThreads();
  }, [open, loadThreads]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, streaming]);

  const send = useCallback(
    async (text: string, mode: ClaudeMode, toThread: string | null) => {
      setError(null);
      setStreaming({ mode, text: "", user: text });
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let id = toThread;
      try {
        const res = await fetch("/api/claude/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId: toThread ?? undefined, mode, text }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          setError(res.status === 401 ? "Session ended. Sign in again." : `Chat failed (${res.status})`);
          return;
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let cut;
          while ((cut = buf.indexOf("\n\n")) >= 0) {
            const chunk = buf.slice(0, cut);
            buf = buf.slice(cut + 2);
            const event = /^event: (.*)$/m.exec(chunk)?.[1];
            const data = JSON.parse(/^data: (.*)$/m.exec(chunk)?.[1] ?? "null");
            if (event === "thread") {
              id = data.id;
              setThreadId(data.id);
            } else if (event === "delta") setStreaming((s) => s && { ...s, text: s.text + data.text });
            else if (event === "error") setError(data.message);
          }
        }
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) setError("Connection to the chat server was lost");
      } finally {
        abortRef.current = null;
        setStreaming(null);
        await Promise.all([loadThread(id), loadThreads()]);
        window.dispatchEvent(new Event("cc-claude-ran"));
      }
    },
    [loadThread, loadThreads],
  );

  // Requests from elsewhere in the app ("Draft resume bullet", resume import) start a new thread.
  const busy = streaming !== null;
  useEffect(() => {
    setAskHandler((text, mode) => {
      if (busy) {
        // one reply at a time (the server does not lock threads)
        setError("Wait for the current reply to finish, then try again.");
        return;
      }
      setThreadId(null);
      setMessages([]);
      send(text, mode, null);
    });
    return () => setAskHandler(null);
  }, [busy, send, setAskHandler]);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get("text") ?? "").trim();
    if (!text || streaming) return;
    form.reset();
    send(text, research ? "research" : "advice", threadId);
  }

  async function onResolved() {
    await loadThread(threadId);
    router.refresh();
  }

  return (
    <aside
      aria-label="Chat"
      aria-hidden={!open}
      className={cn(
        "fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-border bg-overlay shadow-xl transition-transform",
        open ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
    >
      <div className="flex items-center gap-2 border-b border-border p-3">
        <select
          aria-label="Chat thread"
          disabled={busy} // switching mid-reply would send the next message to the wrong thread
          value={threadId ?? ""}
          onChange={(e) => {
            const id = e.target.value || null;
            setThreadId(id);
            loadThread(id);
          }}
          className="h-8 min-w-0 flex-1 rounded border border-input bg-surface-2 px-2 text-sm"
        >
          <option value="">New chat</option>
          {threads.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        {threadId && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (!confirm("Delete this chat and its cards?")) return;
              await deleteThreadAction(threadId);
              setThreadId(null);
              setMessages([]);
              loadThreads();
            }}
          >
            Delete
          </Button>
        )}
        <Button size="sm" variant="ghost" aria-label="Close chat" onClick={() => setOpen(false)}>
          ✕
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {messages.length === 0 && !streaming && (
          <p className="text-sm text-text-muted">
            Ask for advice on your tasks, goals and resume. Turn on Research for live web answers (they don&apos;t see your data).
          </p>
        )}
        <MessageList
          messages={streaming ? [...messages, { id: "pending", role: "user", mode: streaming.mode, content: streaming.user, isError: false, invalidCount: 0, cards: [] }] : messages}
          streaming={streaming}
          onResolved={onResolved}
        />
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={submit} className="space-y-2 border-t border-border p-3">
        <Textarea
          name="text"
          rows={3}
          maxLength={8000}
          placeholder={research ? "Research the web…" : "Ask about your work…"}
          aria-label="Message"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-text-muted">
            <input type="checkbox" checked={research} onChange={(e) => setResearch(e.target.checked)} />
            Research (web, no private data)
          </label>
          {streaming ? (
            <Button size="sm" type="button" variant="outline" onClick={() => abortRef.current?.abort()}>
              Stop
            </Button>
          ) : (
            <Button size="sm" type="submit">
              Send
            </Button>
          )}
        </div>
      </form>
    </aside>
  );
}
