"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setSnippetTagsAction, setTagsAction } from "@/server/projects/actions";
import type { Tag } from "@/server/db/schema";

export function TagEditor({ target, tags }: { target: { kind: "project" | "snippet"; id: string }; tags: Tag[] }) {
  const [text, setText] = useState(tags.map((t) => t.name).join(", "));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function save() {
    const names = text.split(",").map((s) => s.trim()).filter(Boolean);
    start(async () => {
      try {
        await (target.kind === "project" ? setTagsAction(target.id, names) : setSnippetTagsAction(target.id, names));
        setError(null);
      } catch {
        setError("Could not save tags (max 30, 40 characters each).");
      }
    });
  }

  return (
    <div className="space-y-2">
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {tags.map((t) => (
            <li key={t.id}>
              <Link href={`/projects/tags/${encodeURIComponent(t.key)}`} className="hud-pill text-xs hover:text-brand">
                {t.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="flex gap-2"
      >
        <Input aria-label="Tags, comma separated" placeholder="Tags, comma separated" value={text} onChange={(e) => setText(e.target.value)} />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          Save tags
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
