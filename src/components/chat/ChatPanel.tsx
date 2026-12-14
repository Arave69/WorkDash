"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ClaudeMode } from "@/server/claude/protocol";
import { deleteThreadAction, getThreadAction, listThreadsAction } from "@/server/chat/actions";
import type { MessageView, ThreadSummary } from "@/server/chat/views";
import { cn } from "@/lib/utils";
import { CHAT_EFFORTS, CHAT_MODELS, type LimitWindow, type PlanLimits } from "@/lib/claudeOptions";
import { useChat, type ShareTarget } from "./ChatProvider";
import { MessageList } from "./MessageList";
import { useStored } from "./useStored";

type Streaming = { mode: ClaudeMode; text: string; user: string };

const MIN_WIDTH = 360;
const DEFAULT_WIDTH = 448;
const clampWidth = (w: number) => Math.round(Math.max(MIN_WIDTH, Math.min(w, window.innerWidth - 48)));
// a stale localStorage value must not make the server reject the request
const pick = (allowed: readonly string[], v: string) => (allowed.includes(v) ? v : undefined);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const resetLabel = (sec: number | null) =>
  sec == null
    ? ""
    : ` · resets ${new Date(sec * 1000).toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", hour: "numeric", minute: "2-digit" })}`;

function LimitBar({ label, w }: { label: string; w?: LimitWindow }) {
  if (!w) return null;
  return (
    <div className="min-w-0 flex-1" title={`${label}: ${w.pct}% used${resetLabel(w.resetsAt)}`}>
      <div className="flex justify-between gap-1 truncate">
        <span>
          {label} {w.pct}%
        </span>
        <span className="truncate">{resetLabel(w.resetsAt).replace(" · ", "")}</span>
      </div>
      <div className="h-1 rounded-full bg-surface-2" role="progressbar" aria-label={`${label} plan usage`} aria-valuenow={w.pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-1 rounded-full", w.pct >= 80 ? "bg-danger" : "bg-brand")} style={{ width: `${Math.min(100, w.pct)}%` }} />
      </div>
    </div>
  );
}

export function ChatPanel() {
  const { open, setOpen, setAskHandler, setOpenThreadHandler } = useChat();
  const router = useRouter();
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [research, setResearch] = useState(false);
  const [streaming, setStreaming] = useState<Streaming | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limits, setLimits] = useState<PlanLimits | null>(null);
  const [model, setModel] = useStored("cc-chat-model", "");
  const [effort, setEffort] = useStored("cc-chat-effort", "");
  const [widthRaw, setWidth] = useStored("cc-chat-width", String(DEFAULT_WIDTH));
  const [full, setFull] = useStored("cc-chat-full", "");
  const width = Number(widthRaw) || DEFAULT_WIDTH;
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const loadThreads = useCallback(() => listThreadsAction().then(setThreads), []);
  const loadThread = useCallback((id: string | null) => (id ? getThreadAction(id).then(setMessages) : setMessages([])), []);

  useEffect(() => {
    if (!open) return;
    loadThreads();
    fetch("/api/claude/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => s?.limits && setLimits(s.limits))
      .catch(() => {});
  }, [open, loadThreads]);

  // Drag the left edge to resize; the pointer is captured so the drag survives leaving the handle.
  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setWidth(String(clampWidth(window.innerWidth - ev.clientX)));
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, streaming]);

  const send = useCallback(
    async (text: string, mode: ClaudeMode, toThread: string | null, share?: ShareTarget) => {
      setError(null);
      setStreaming({ mode, text: "", user: text });
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let id = toThread;
      try {
        const res = await fetch("/api/claude/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ threadId: toThread ?? undefined, mode, text, share, model: pick(CHAT_MODELS, model), effort: pick(CHAT_EFFORTS, effort) }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const msg = res.status === 409 ? (await res.json().catch(() => null))?.error : null;
          // keep the question: put it back so the owner can see and resend it
          // helpers (outcomes, similar, bullets) send a label, not a question: only show the error
          if ((!share || share.kind === "project.ask" || share.kind === "snippet.ask") && inputRef.current && !inputRef.current.value) inputRef.current.value = text;
          setError(res.status === 401 ? "Session ended. Sign in again." : (msg ?? `Chat failed (${res.status})`));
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
            else if (event === "usage") setLimits(data);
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
    [loadThread, loadThreads, model, effort],
  );

  // Requests from elsewhere in the app ("Draft resume bullet", resume import) start a new thread.
  const busy = streaming !== null;
  useEffect(() => {
    setAskHandler((text, mode, share) => {
      if (busy) {
        // one reply at a time (the server does not lock threads)
        setError("Wait for the current reply to finish, then try again.");
        return;
      }
      setThreadId(null);
      setMessages([]);
      send(text, mode, null, share);
    });
    return () => setAskHandler(null);
  }, [busy, send, setAskHandler]);

  useEffect(() => {
    setOpenThreadHandler((id) => {
      if (busy) {
        setError("Wait for the current reply to finish, then try again.");
        return;
      }
      setError(null);
      setThreadId(id);
      loadThread(id);
    });
    return () => setOpenThreadHandler(null);
  }, [busy, loadThread, setOpenThreadHandler]);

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
        "fixed inset-y-0 right-0 z-40 flex max-w-full flex-col border-l border-border bg-overlay shadow-xl backdrop-blur-2xl transition-transform",
        open ? "translate-x-0" : "pointer-events-none translate-x-full",
      )}
      style={{ width: full ? "100%" : width }}
    >
      {!full && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize chat"
          aria-valuenow={width}
          aria-valuemin={MIN_WIDTH}
          tabIndex={0}
          title="Drag to resize"
          onPointerDown={startResize}
          onDoubleClick={() => setWidth(String(DEFAULT_WIDTH))}
          onKeyDown={(e) => {
            const step = e.key === "ArrowLeft" ? 32 : e.key === "ArrowRight" ? -32 : 0;
            if (!step) return;
            e.preventDefault();
            setWidth(String(clampWidth(width + step)));
          }}
          className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none hover:bg-brand/40 focus-visible:bg-brand/40 focus-visible:outline-none"
        />
      )}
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
        <Button
          size="sm"
          variant="ghost"
          aria-label={full ? "Exit full screen" : "Full screen"}
          aria-pressed={!!full}
          title={full ? "Exit full screen" : "Full screen"}
          onClick={() => setFull(full ? "" : "1")}
        >
          {full ? "⤡" : "⤢"}
        </Button>
        <Button size="sm" variant="ghost" aria-label="Close chat" onClick={() => setOpen(false)}>
          ✕
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <div className={cn(full && "mx-auto max-w-4xl")}>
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
      </div>

      <form onSubmit={submit} className={cn("w-full space-y-2 border-t border-border p-3", full && "mx-auto max-w-4xl")}>
        <Textarea
          ref={inputRef}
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
        <div className="flex items-center gap-2 text-xs text-text-muted">
          <select
            aria-label="Model"
            value={model}
            disabled={busy}
            onChange={(e) => setModel(e.target.value)}
            className="h-7 min-w-0 flex-1 rounded border border-input bg-surface-2 px-1"
          >
            <option value="">Default model</option>
            {CHAT_MODELS.map((m) => (
              <option key={m} value={m}>
                {cap(m)}
              </option>
            ))}
          </select>
          <select
            aria-label="Effort"
            value={effort}
            disabled={busy}
            onChange={(e) => setEffort(e.target.value)}
            className="h-7 min-w-0 flex-1 rounded border border-input bg-surface-2 px-1"
          >
            <option value="">Default effort</option>
            {CHAT_EFFORTS.map((x) => (
              <option key={x} value={x}>
                {x === "xhigh" ? "Extra high" : cap(x)} effort
              </option>
            ))}
          </select>
        </div>
        {limits ? (
          <div className="flex gap-3 text-[11px] text-text-muted">
            <LimitBar label="5-hour" w={limits.fiveHour} />
            <LimitBar label="Weekly" w={limits.sevenDay} />
          </div>
        ) : (
          <p className="text-[11px] text-text-muted">Plan usage shows after the next reply.</p>
        )}
      </form>
    </aside>
  );
}
