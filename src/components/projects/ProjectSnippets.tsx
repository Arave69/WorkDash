"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { linkSnippetAction, unlinkSnippetAction } from "@/server/projects/actions";
import type { Snippet } from "@/server/db/schema";
import { CopyCodeButton } from "./CopyCodeButton";
import { NewSnippetDialog } from "./NewSnippetDialog";

export function ProjectSnippets({
  projectId,
  hidden,
  linked,
  options,
}: {
  projectId: string;
  hidden: boolean;
  linked: Snippet[];
  options: { id: string; title: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [pending, start] = useTransition();
  const linkedIds = new Set(linked.map((s) => s.id));
  const available = options.filter((o) => !linkedIds.has(o.id));

  function run(fn: () => Promise<void>, msg: string, after?: () => void) {
    start(async () => {
      try {
        await fn();
        setError(null);
        after?.();
      } catch {
        setError(msg);
      }
    });
  }

  return (
    <div className="space-y-3">
      {linked.length === 0 ? (
        <p className="text-sm text-text-muted">No code linked yet.</p>
      ) : (
        <ul className="space-y-2">
          {linked.map((s) => (
            <li key={s.id} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/projects/code/${s.id}`} className="min-w-0 break-words font-medium hover:text-brand">
                  {s.title}
                </Link>
                {s.language && <span className="hud-pill text-xs">{s.language}</span>}
                <span className="flex-1" />
                <CopyCodeButton code={s.code} />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => unlinkSnippetAction(projectId, s.id), "Could not unlink the snippet. Try again.")}
                >
                  Unlink
                </Button>
              </div>
              {s.adaptNotes && (
                <p className="line-clamp-2 text-sm text-text-muted">
                  <span className="font-medium text-text">How to adapt: </span>
                  {s.adaptNotes}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Snippet to link"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-sm"
          >
            <option value="">Link a snippet…</option>
            {available.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending || !pick}
            onClick={() => run(() => linkSnippetAction(projectId, pick), "Could not link the snippet. Try again.", () => setPick(""))}
          >
            Link
          </Button>
          <NewSnippetDialog projectId={projectId} />
        </div>
        {hidden && <p className="text-xs text-text-muted">Snippets linked here become hidden from Claude.</p>}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
