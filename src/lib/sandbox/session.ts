import { errorResult, type Result } from "./result";

/** What both sandboxes hand back once booted. `alive()` turns false after Stop or a crash. */
export type Runner = { run(code: string): Promise<Result>; close(): void; setupError?: string; alive(): boolean };

export const crashMessage = (kind: "Python" | "SQL", detail: string) =>
  `The ${kind} sandbox crashed${detail ? `: ${detail}` : ""}. Run again to restart it.`;

/** Report a dead or unreadable worker once. A run must never wait on a worker that can no longer answer. */
export function watchWorker(worker: Worker, kind: "Python" | "SQL", onCrash: (message: string) => void): void {
  worker.addEventListener("error", (e) => onCrash(crashMessage(kind, (e as ErrorEvent).message ?? "")));
  worker.addEventListener("messageerror", () => onCrash(crashMessage(kind, "a message from the worker could not be read")));
}

type Hooks = { onStarting(): void; onRunning(): void; onSetupError(message: string): void };

/**
 * One lab's runner across Runs: starts it on demand, reuses it while alive,
 * and drops it after Stop, a crash or a failed start so the next Run boots fresh.
 */
export function labSession(open: (signal: AbortSignal) => Promise<Runner>) {
  let lab: Promise<Runner> | null = null;
  let ctl: AbortController | null = null;

  return {
    async run(code: string, hooks: Hooks): Promise<Result> {
      if (!lab) {
        ctl = new AbortController();
        hooks.onStarting();
        lab = open(ctl.signal).then((r) => {
          if (r.setupError) hooks.onSetupError(r.setupError);
          return r;
        });
      }
      const mine = lab;
      try {
        const runner = await mine;
        hooks.onRunning();
        const result = await runner.run(code);
        if (!runner.alive() && lab === mine) lab = null;
        return result;
      } catch (e) {
        if (lab === mine) lab = null;
        return errorResult(`Could not start the lab: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    stop() {
      ctl?.abort(); // terminates the worker
      lab = null;
    },
  };
}
