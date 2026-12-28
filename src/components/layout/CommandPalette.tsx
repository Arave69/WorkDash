"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { KeyboardIcon, MessageSquareIcon, PlusIcon, SearchIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useChat } from "@/components/chat/ChatProvider";
import { cn } from "@/lib/utils";
import { NAV } from "./Sidebar";

type Cmd = { id: string; label: string; icon: LucideIcon; hint?: string; run: () => void };

/** Focus the add-task box, going to Today first when this page has none. */
function focusQuickAdd(go: (href: string) => void) {
  const find = () => document.querySelector<HTMLInputElement>("[data-quick-add]");
  const now = find();
  if (now) return now.focus();
  go("/");
  const obs = new MutationObserver(() => {
    const el = find();
    if (!el) return;
    el.focus();
    obs.disconnect();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => obs.disconnect(), 5000);
}

/** Ctrl/⌘K: jump to any page or filter, or run a common action. No search backend: it filters a fixed list. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const chat = useChat();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const pending = useRef<(() => void) | null>(null);
  const opener = useRef<HTMLElement>(null);
  const listId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  const go = (href: string) => router.push(href);
  const cmds: Cmd[] = [
    ...NAV.flatMap((i) => [
      { id: i.href, label: i.label, icon: i.icon, run: () => go(i.href) },
      ...(i.subs ?? []).map((s) => ({ id: s.href ?? `${i.href}?${s.query}`, label: `${i.label} · ${s.label}`, icon: i.icon, run: () => go(s.href ?? `${i.href}?${s.query}`) })),
    ]),
    { id: "add", label: "Add a task", icon: PlusIcon, hint: "/", run: () => focusQuickAdd(go) },
    { id: "chat", label: "Open chat", icon: MessageSquareIcon, hint: "Ctrl J", run: () => chat.setOpen(true) },
    { id: "keys", label: "Keyboard shortcuts", icon: KeyboardIcon, hint: "?", run: () => window.dispatchEvent(new Event("cc-show-shortcuts")) },
  ];
  const needle = q.trim().toLowerCase();
  const list = needle ? cmds.filter((c) => c.label.toLowerCase().includes(needle)) : cmds;
  const active = Math.min(sel, list.length - 1);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  const change = (v: boolean) => {
    if (!v) {
      setQ("");
      setSel(0);
    }
    onOpenChange(v);
  };
  // Run after the dialog has closed, so the action can move focus (e.g. into the add-task box).
  const choose = (c: Cmd | undefined) => {
    if (!c) return;
    pending.current = c.run;
    change(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && list.length) {
      e.preventDefault();
      setSel((active + step + list.length) % list.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(list[active]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-[16%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg"
        onOpenAutoFocus={() => (opener.current = document.activeElement as HTMLElement)}
        // There is no trigger to return to, and the palette can open over another dialog.
        onCloseAutoFocus={(e) => {
          const run = pending.current;
          pending.current = null;
          e.preventDefault();
          if (run) run();
          else if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogTitle className="sr-only">Go to</DialogTitle>
        <div className="flex items-center gap-3 border-b border-border px-4">
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={list.length ? `${listId}-${active}` : undefined}
            aria-label="Go to a page or action"
            placeholder="Go to a page or action…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={onKeyDown}
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-heading outline-none placeholder:text-text-muted focus-visible:shadow-none md:text-sm"
          />
          <kbd className="rounded-md border border-border px-1.5 text-[11px] leading-5 text-text-muted">Esc</kbd>
        </div>
        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[min(22rem,60vh)] overflow-y-auto p-2">
          {list.map((c, i) => (
            <li
              key={c.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onClick={() => choose(c)}
              onPointerMove={() => i !== active && setSel(i)}
              className={cn(
                "flex h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm transition-colors",
                i === active ? "bg-white/10 text-heading" : "text-text-muted",
              )}
            >
              <c.icon aria-hidden="true" className={cn("size-4 shrink-0", i === active && "text-brand")} strokeWidth={1.75} />
              <span className="flex-1 truncate">{c.label}</span>
              {c.hint && <kbd className="rounded-md border border-border px-1.5 text-[11px] leading-5 text-text-muted">{c.hint}</kbd>}
            </li>
          ))}
        </ul>
        {!list.length && <p className="px-3 pb-6 text-center text-sm text-text-muted">Nothing matches “{q.trim()}”.</p>}
      </DialogContent>
    </Dialog>
  );
}
