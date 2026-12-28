"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon, ChevronUpIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { addStepAction, deleteStepAction, moveStepAction, renameStepAction, setStepDoneAction } from "@/server/tasks/actions";
import type { TaskView } from "@/server/tasks/view";

/** A step action's error message, or null. A request that never arrives counts as an error too. */
export const stepError = (action: Promise<string | null>) => action.catch(() => "That didn't save. Try again.");

export function TaskSteps({ task, id }: { task: TaskView; id: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Kept per step, so that another step action succeeding does not hide a refused rename.
  const [renameErrors, setRenameErrors] = useState<Record<string, string | null>>({});
  const setRenameError = (stepId: string, message: string | null) => setRenameErrors((all) => ({ ...all, [stepId]: message }));
  const adding = useRef(false);
  const addField = useRef<HTMLInputElement>(null);
  const refocus = useRef<HTMLElement>(null);

  // Reordering moves the row in the page, which can drop focus from its button.
  useEffect(() => {
    if (refocus.current?.isConnected) refocus.current.focus();
    refocus.current = null;
  }, [task.steps]);

  const run = async (action: Promise<string | null>) => {
    const message = await stepError(action);
    setError(message);
    return message === null;
  };

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const sent = text;
    if (adding.current || !sent.trim()) return;
    adding.current = true;
    // Anything typed while saving is kept.
    if (await run(addStepAction(task.id, sent, false))) setText((now) => (now === sent ? "" : now));
    adding.current = false;
  }

  return (
    <div id={id} className="mt-2 space-y-1 border-t border-border pt-2">
      <ul aria-label={`Steps for "${task.title}"`} className="space-y-1">
        {task.steps.map((s, i) => {
          const move = (dir: "up" | "down", button: HTMLElement) => {
            refocus.current = button;
            void run(moveStepAction(s.id, dir)).then((ok) => {
              if (!ok) refocus.current = null;
            });
          };
          const rename = (el: HTMLInputElement) => {
            if (el.value.trim() !== s.text) void stepError(renameStepAction(s.id, el.value)).then((message) => setRenameError(s.id, message));
          };
          return (
            <li key={s.id} className="touch-targets flex flex-wrap items-center gap-1.5">
              <Checkbox
                // 44px tap area on touch (15px from inside the 1px border), and a margin so it stops short of the text field.
                className="pointer-coarse:mr-2 pointer-coarse:after:-inset-x-[15px] pointer-coarse:after:-inset-y-[15px]"
                checked={s.doneAt !== null}
                aria-label={`Step "${s.text}" done`}
                onCheckedChange={(v) => void run(setStepDoneAction(s.id, v === true))}
              />
              <Input
                aria-label={`Step ${i + 1} text`}
                defaultValue={s.text}
                maxLength={200}
                className="flex-1"
                onChange={() => setRenameError(s.id, null)}
                onBlur={(e) => rename(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") rename(e.currentTarget);
                  if (e.key === "Escape") {
                    e.currentTarget.value = s.text;
                    setRenameError(s.id, null);
                  }
                }}
              />
              {/* aria-disabled, not disabled: a step moved to the end must keep focus on its button. */}
              <Button size="icon-xs" variant="ghost" className="aria-disabled:opacity-40" aria-disabled={i === 0} aria-label={`Move "${s.text}" up`} onClick={(e) => move("up", e.currentTarget)}>
                <ChevronUpIcon />
              </Button>
              <Button size="icon-xs" variant="ghost" className="aria-disabled:opacity-40" aria-disabled={i === task.steps.length - 1} aria-label={`Move "${s.text}" down`} onClick={(e) => move("down", e.currentTarget)}>
                <ChevronDownIcon />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Delete step "${s.text}"`}
                onClick={async () => {
                  if (!(await run(deleteStepAction(s.id)))) return;
                  setRenameError(s.id, null);
                  addField.current?.focus();
                }}
              >
                <Trash2Icon />
              </Button>
              {renameErrors[s.id] && (
                <p role="alert" className="basis-full text-xs text-danger">
                  {renameErrors[s.id]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="touch-targets">
        <Input ref={addField} aria-label={`Add a step to "${task.title}"`} placeholder="Add step…" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
      </form>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
