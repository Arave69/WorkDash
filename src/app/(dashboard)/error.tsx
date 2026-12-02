"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 rounded-lg border border-border bg-surface p-6">
      <h2 className="font-semibold">Something went wrong</h2>
      <p className="text-sm text-text-muted">
        The last action didn&apos;t finish. The item may have been changed in another tab, or your session may have ended.
      </p>
      {error.digest && <p className="font-mono text-xs text-text-muted">Ref: {error.digest}</p>}
      <div className="flex gap-2">
        <Button size="sm" onClick={reset}>
          Try again
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href="/login">Sign in again</Link>
        </Button>
      </div>
    </div>
  );
}
