"use client";

import Link from "next/link";
import { useEffect, useId, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { quickAddAction } from "@/server/tasks/actions";
import { parseQuickAdd } from "@/server/tasks/quickAdd";
import { fmtMin } from "@/lib/format";
import { cn } from "@/lib/utils";

function estimateOf(text: string): number | null {
  try {
    return parseQuickAdd(text).estimateMin;
  } catch {
    return null;
  }
}

export function QuickAdd({
  scheduleToday,
  goalId,
  projectId,
  placeholder,
  hiddenByFilter,
}: {
  scheduleToday: boolean;
  goalId?: string;
  projectId?: string;
  placeholder?: string;
  /** The page's current filter would hide a new task: say so after adding. */
  hiddenByFilter?: boolean;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hintId = useId();
  const where = goalId ? "this goal" : scheduleToday ? "today" : "the backlog";
  const est = estimateOf(text);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(null), 5000);
    return () => clearTimeout(t);
  }, [added]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const err = await quickAddAction(text, scheduleToday, goalId, projectId);
          setError(err);
          if (!err) {
            setAdded(parseQuickAdd(text).title);
            setText("");
          }
        });
      }}
      className="space-y-1"
    >
      <div className="relative">
        <Input
          data-quick-add=""
          aria-label="Quick add task"
          aria-keyshortcuts="/"
          aria-describedby={hintId}
          placeholder={placeholder ?? "Add a task…"}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAdded(null);
          }}
          disabled={pending}
          className={cn("h-10", est != null && "pr-24")}
        />
        {est != null && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-brand">
            est {fmtMin(est)}
          </span>
        )}
      </div>
      {/* In goal cards the hint shows only while typing, to keep each card quiet. */}
      <p id={hintId} className={cn("text-xs text-text-muted", goalId && !text && "sr-only")}>
        Adds to {where}. End with ~30m or ~1h30m to set an estimate.
      </p>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <p role="status" className="text-xs text-success">
        {added && (
          <>
            Added “{added}” to {where}.
            {hiddenByFilter && (
              <>
                {" "}The current filter hides it.{" "}
                <Link href="/tasks" className="text-brand underline underline-offset-2">
                  Show all tasks
                </Link>
              </>
            )}
          </>
        )}
      </p>
    </form>
  );
}
