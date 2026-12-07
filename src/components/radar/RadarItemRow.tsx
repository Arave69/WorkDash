"use client";

import { useState, useTransition } from "react";
import type { RadarItem } from "@/server/db/schema";
import { BookmarkPlusIcon, TargetIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dismissItemAction, makeGoalFromItemAction, saveItemAsTaskAction } from "@/server/radar/actions";
import { cn } from "@/lib/utils";

export function RadarItemRow({ item }: { item: RadarItem }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: (id: string) => Promise<void>) =>
    start(async () => {
      setErr(null);
      try {
        await fn(item.id);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Failed");
      }
    });

  return (
    <article className={cn("hud-panel hud-lift space-y-1 p-3", pending && "opacity-60")}>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
        {item.title}
      </a>
      <p className="text-xs text-text-muted">
        {[item.sourceName, item.publishedAt].filter(Boolean).join(" · ")}
      </p>
      {item.summary && <p className="text-sm text-text-muted">{item.summary}</p>}
      {err && <p className="text-xs text-danger">{err}</p>}
      {item.status === "new" && (
        <div className="flex flex-wrap gap-1 pt-1">
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(saveItemAsTaskAction)}>
            <BookmarkPlusIcon aria-hidden="true" />
            Save as learning task
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(makeGoalFromItemAction)}>
            <TargetIcon aria-hidden="true" />
            Make goal
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(dismissItemAction)}>
            <XIcon aria-hidden="true" />
            Dismiss
          </Button>
        </div>
      )}
    </article>
  );
}
