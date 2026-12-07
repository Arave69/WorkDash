"use client";

import { useRef, useState } from "react";
import { UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChat } from "@/components/chat/ChatProvider";

/** Reads a PDF/DOCX on the server (locally), then asks Claude for role and bullet cards. */
export function ImportResume() {
  const input = useRef<HTMLInputElement>(null);
  const { ask } = useChat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/resume/import", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setError(body.error ?? `Import failed (${res.status})`);
      else ask(body.prompt, "advice");
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        ref={input}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()} title="PDF or DOCX, up to 5 MB">
        <UploadIcon aria-hidden="true" />
        {busy ? "Reading…" : "Import resume"}
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
