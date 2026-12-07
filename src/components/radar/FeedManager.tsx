"use client";

import { useState, useTransition } from "react";
import type { RssFeed } from "@/server/db/schema";
import { RssIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addFeedAction, deleteFeedAction, setFeedEnabledAction } from "@/server/radar/actions";

export function FeedManager({ feeds }: { feeds: RssFeed[] }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const guard = (fn: () => Promise<void>) =>
    start(async () => {
      setErr(null);
      try {
        await fn();
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Failed");
      }
    });

  return (
    <section aria-label="RSS feeds" className="space-y-2 hud-panel p-4">
      <h2 className="hud-title">
        <RssIcon aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
        RSS feeds
      </h2>
      {feeds.map((f) => (
        <div key={f.id} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 break-all">
            {f.name} <span className="text-text-muted">{f.url}</span>
            {f.lastError && <span className="block text-xs text-danger">Last error: {f.lastError}</span>}
          </span>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => guard(() => setFeedEnabledAction(f.id, !f.enabled))}>
            {f.enabled ? "Disable" : "Enable"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => confirm(`Delete feed "${f.name}"?`) && guard(() => deleteFeedAction(f.id))}
          >
            Delete
          </Button>
        </div>
      ))}
      <form
        className="flex flex-wrap gap-2"
        action={(fd) =>
          guard(() => addFeedAction({ name: String(fd.get("name")), url: String(fd.get("url")) }))
        }
      >
        <Input name="name" placeholder="Name" aria-label="Feed name" required className="w-40" />
        <Input name="url" type="url" placeholder="https://…/feed.xml" aria-label="Feed URL" required className="min-w-0 flex-1" />
        <Button type="submit" disabled={pending}>
          Add feed
        </Button>
      </form>
      {err && <p className="text-xs text-danger">{err}</p>}
    </section>
  );
}
