"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteScreenshotAction } from "@/server/projects/actions";

const MAX_BYTES = 5 * 1024 * 1024; // mirrors the server limit; the server file imports fs
const BAD_FILE = "Upload a PNG, JPEG or WebP image up to 5 MB.";

function Shot({ id, caption }: { id: string; caption: string | null }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const src = `/api/projects/screenshots/${id}`;
  return (
    <li className="min-w-0 space-y-1">
      <a href={src} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} loading="lazy" alt={caption ?? "Screenshot"} className="aspect-video w-full rounded-md border border-border object-cover" />
      </a>
      {caption && <p className="break-words text-xs text-text-muted">{caption}</p>}
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        aria-label={caption ? `Delete screenshot ${caption}` : "Delete screenshot"}
        onClick={() => {
          if (!confirm("Delete this screenshot?")) return;
          start(async () => {
            try {
              await deleteScreenshotAction(id);
              router.refresh();
            } catch {
              setError("Could not delete. Try again.");
            }
          });
        }}
      >
        Delete
      </Button>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

export function ProjectScreenshots({ projectId, shots }: { projectId: string; shots: { id: string; caption: string | null }[] }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const f = file.current?.files?.[0];
    if (!f || f.size > MAX_BYTES) return setError(BAD_FILE);
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", f);
      form.set("caption", caption);
      const res = await fetch(`/api/projects/${projectId}/screenshots`, { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error ?? `Upload failed (${res.status})`);
      if (file.current) file.current.value = "";
      setCaption("");
      router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {shots.length === 0 ? (
        <p className="text-sm text-text-muted">No screenshots yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {shots.map((s) => (
            <Shot key={s.id} id={s.id} caption={s.caption} />
          ))}
        </ul>
      )}
      <form onSubmit={onSubmit} className="space-y-2">
        <div className="space-y-1">
          <Label htmlFor="shot-file">Image</Label>
          <Input id="shot-file" ref={file} type="file" accept="image/png,image/jpeg,image/webp" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="shot-caption">Caption (optional)</Label>
          <Input id="shot-caption" value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} />
        </div>
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? "Uploading…" : "Upload"}
        </Button>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
