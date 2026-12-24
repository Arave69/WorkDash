"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { fmtMin, parseMinutes } from "@/lib/format";
import { updateTaskAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";
import { stepError } from "./TaskSteps";

const MAX_MIN = 100 * 60;

/**
 * The estimate as a field on the row. Enter or leaving it saves, Escape cancels.
 * `onClose` gets the estimate now on the task when focus should go back, and nothing when the owner moved elsewhere.
 */
export function EstimateField({
  task,
  inputRef,
  onClose,
}: {
  task: TaskView;
  inputRef: React.Ref<HTMLInputElement>;
  onClose: (refocus?: { estimate: number | null }) => void;
}) {
  const [text, setText] = useState(task.estimateMin ? fmtMin(task.estimateMin) : "");
  const [error, setError] = useState<string | null>(null);
  // Enter is followed by a blur, and so is closing: neither may save twice.
  const busy = useRef(false);

  async function commit(byKey: boolean) {
    if (busy.current) return;
    const min = text.trim() ? parseMinutes(text) : null;
    if (text.trim() && min === null) return setError("Type a time such as 45m, 1h30m or 2h.");
    if (min !== null && min > MAX_MIN) return setError("The limit is 100 hours.");
    busy.current = true;
    if (min !== task.estimateMin) {
      const message = await stepError(updateTaskAction(task.id, { estimateMin: min }).then(() => null));
      if (message !== null) {
        busy.current = false;
        return setError(message);
      }
    }
    onClose(byKey ? { estimate: min } : undefined);
  }

  return (
    <>
      <Input
        ref={inputRef}
        autoFocus
        aria-label={`Estimate for "${task.title}"`}
        aria-invalid={error !== null}
        placeholder="1h30m"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        onBlur={() => void commit(false)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void commit(true);
          if (e.key === "Escape") {
            busy.current = true;
            onClose({ estimate: task.estimateMin });
          }
        }}
        // No taller than the meta line it sits in.
        className="inline-block h-5 w-24 py-0 md:text-xs pointer-coarse:h-7"
      />
      {error && (
        <span role="alert" className="block text-danger">
          {error}
        </span>
      )}
    </>
  );
}
