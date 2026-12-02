"use client";

import { useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { quickAddAction } from "@/server/tasks/actions";

export function QuickAdd({ scheduleToday, goalId, placeholder }: { scheduleToday: boolean; goalId?: string; placeholder?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const text = ref.current?.value ?? "";
        start(async () => {
          const err = await quickAddAction(text, scheduleToday, goalId);
          setError(err);
          if (!err && ref.current) ref.current.value = "";
        });
      }}
      className="space-y-1"
    >
      <Input
        ref={ref}
        aria-label="Quick add task"
        placeholder={placeholder ?? "Add a task… (end with ~30m to estimate)"}
        disabled={pending}
        className="h-10"
      />
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
