"use client";

import { useState, useTransition } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addLinkAction, deleteLinkAction } from "@/server/projects/actions";
import type { ProjectLink } from "@/server/db/schema";

export function LinkList({ projectId, links }: { projectId: string; links: ProjectLink[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function add(form: HTMLFormElement) {
    const f = new FormData(form);
    start(async () => {
      try {
        await addLinkAction(projectId, { label: String(f.get("label")), url: String(f.get("url")) });
        setError(null);
        form.reset();
      } catch (e) {
        setError(e instanceof Error && e.message ? e.message : "Could not add link. Use a label and an http(s) URL.");
      }
    });
  }

  return (
    <div className="space-y-2">
      {links.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {links.map((l) => (
            <li key={l.id} className="hud-pill flex items-center gap-1 text-xs">
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                {l.label}
              </a>
              <button
                type="button"
                aria-label={`Remove link ${l.label}`}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    try {
                      await deleteLinkAction(l.id);
                      setError(null);
                    } catch {
                      setError("Could not remove the link. Try again.");
                    }
                  })
                }
                className="text-text-muted hover:text-danger"
              >
                <XIcon className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add(e.currentTarget);
        }}
        className="flex flex-wrap gap-2"
      >
        <Input name="label" aria-label="Link label" placeholder="Label" required maxLength={80} className="w-32" />
        <Input name="url" aria-label="Link URL" placeholder="https://…" required className="min-w-0 flex-1" />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          Add link
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
