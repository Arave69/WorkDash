"use client";

import { useRef, useState } from "react";
import type { TaskView } from "@/server/tasks/view";
import { useUndoable } from "@/lib/useUndoable";
import { deleteTaskAction, setTaskStatusAction, startTimerAction, stopTimerAction, extendTaskAction, updateTaskAction, type TimerResult } from "@/server/tasks/actions";
import { needsStopAnswer, type StopChoice } from "@/lib/timer";
import { clearAfterStop, showAfterStop } from "./AfterStop";
import { stepError } from "./stepError";
import { keepFocus } from "./taskDialog";

/** A timer action, and what to do once it has worked. */
type Job = { run: (stop?: StopChoice) => Promise<TimerResult>; then?: (logged: number | null, stop?: StopChoice) => void };

/** What a task row can do: its timer, its tick, its day and its delete. */
export function useTaskActions(task: TaskView) {
  const [ask, setAsk] = useState<{ title: string; startedAt: number; answer: (stop: StopChoice) => Promise<string | null> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const deleteAnswer = useRef<StopChoice>(undefined);

  const saving = useRef(0);

  /** A change to the day or duration made straight from a menu or a button. */
  async function change(action: Promise<void>) {
    saving.current++;
    setError(null);
    setError(await stepError(action.then(() => null)));
    saving.current--;
    // The control that was used can be gone once the row shows the change.
    keepFocus(task.id);
  }
  const move = (scheduledFor: string | null) => void change(updateTaskAction(task.id, { scheduledFor }));

  // Extending adds days each time, so a double click must not send it twice. A day choice sets the same day again.
  const extend = (days: number) => void (saving.current || change(extendTaskAction(task.id, days)));

  /** Every timer action ends here. Returns the error message, if there is one. */
  async function attempt(job: Job, stop?: StopChoice): Promise<string | null> {
    setBusy(true);
    const r = await job.run(stop).catch(() => ({ ok: false as const, error: "That didn't save. Try again." }));
    setBusy(false);
    if (r.ok) {
      setAsk(null);
      job.then?.(r.logged, stop);
    } else if ("question" in r) setAsk({ title: r.question.title, startedAt: r.question.startedAt, answer: (s) => attempt(job, s) });
    else return r.error;
    return null;
  }

  /** `stopping` is the start of this row's timer when the action would stop it. */
  async function act(job: Job, stopping: number | null = null) {
    if (busy) return;
    setError(null);
    if (stopping !== null && needsStopAnswer(stopping, Date.now())) setAsk({ title: task.title, startedAt: stopping, answer: (s) => attempt(job, s) });
    else setError(await attempt(job));
  }

  const stopJob: Job = { run: (stop) => stopTimerAction(task.id, stop) };

  const removal = useUndoable(async () => {
    let deleted = false;
    const job: Job = {
      run: (stop) => deleteTaskAction(task.id, stop),
      then: () => {
        deleted = true;
        clearAfterStop(task.id);
      },
    };
    const message = await attempt(job, deleteAnswer.current);
    setError(message);
    // Throwing brings the row back: the task was not deleted.
    if (!deleted) throw new Error("Not deleted");
  });

  /** The timer is not stopped here: the answer goes with the delete, so Undo leaves it running. */
  function remove() {
    const startedAt = task.timerStartedAt;
    const arm = (stop?: StopChoice) => {
      deleteAnswer.current = stop;
      setAsk(null);
      removal.arm();
    };
    setError(null);
    if (startedAt === null) arm();
    else if (!needsStopAnswer(startedAt, Date.now())) arm({ startedAt, at: Date.now() });
    else
      setAsk({
        title: task.title,
        startedAt,
        answer: async (stop) => {
          arm(stop);
          return null;
        },
      });
  }

  // Ticking can take the row off its list, so focus needs a home, as after a day change.
  const setDone = (done: boolean) =>
    void act({ run: (stop) => setTaskStatusAction(task.id, done ? "done" : "todo", stop), then: () => keepFocus(task.id) }, done ? task.timerStartedAt : null);

  const toggleTimer = () =>
    void (task.timerStartedAt != null
      ? act({ ...stopJob, then: (logged, stop) => showAfterStop(task, logged !== null && stop?.at === null ? "skipped" : logged) }, task.timerStartedAt)
      : act({ run: (stop) => startTimerAction(task.id, stop), then: () => clearAfterStop(task.id) }));

  // Closing while an answer is on its way would lose a refusal.
  const closeQuestion = () => !busy && setAsk(null);

  return { ask, error, busy, removal, move, extend, setDone, toggleTimer, remove, closeQuestion };
}
