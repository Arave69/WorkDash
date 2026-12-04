import { errorResult, toResult, type Result } from "./result";
import { crashMessage, watchWorker, type Runner } from "./session";

export { PY_LOCKDOWN, bootPython, evalBlocked, forwardCrashes, lockdown, type LoadPyodide } from "./pyodide-boot";

/** Sandboxed code can postMessage anything, so keep only well-shaped data. */
export function cleanResult(r: unknown): Result {
  const o = (r ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const t = toResult(Array.isArray(o.columns) ? o.columns.map(String) : [], Array.isArray(o.rows) ? o.rows.filter(Array.isArray) : []);
  return {
    ...t,
    truncated: t.truncated || o.truncated === true,
    stdout: str(o.stdout),
    error: str(o.error),
  };
}

export type PythonLab = Runner;
type FromWorker =
  | { type: "ready"; setupError?: unknown }
  | { type: "failed"; error: string }
  | { type: "crashed"; error?: unknown }
  | { type: "result"; id: number; result: Result };

const newWorker = () => new Worker(new URL("./pyodide.worker.ts", import.meta.url), { type: "module" });

/**
 * Main side: Pyodide lives in a dedicated worker. Stop (close) or any worker
 * crash terminates it and ends pending runs with an error, so neither a
 * `while True` nor a fatal Pyodide error can leave a run waiting forever.
 */
export function openPythonLab(setupCode: string | null, signal?: AbortSignal, makeWorker: () => Worker = newWorker): Promise<PythonLab> {
  const worker = makeWorker();
  const pending = new Map<number, (r: Result) => void>();
  let nextId = 0;
  let dead: string | null = null;

  return new Promise((resolve, reject) => {
    const close = (why = "Stopped") => {
      dead ??= why;
      worker.terminate();
      for (const done of pending.values()) done(errorResult(dead));
      pending.clear();
      reject(new Error(dead));
    };
    if (signal?.aborted) return close();
    signal?.addEventListener("abort", () => close(), { once: true });
    watchWorker(worker, "Python", close);
    worker.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === "ready") {
        resolve({
          run: (code) =>
            new Promise((done) => {
              if (dead) return done(errorResult(dead));
              const id = nextId++;
              pending.set(id, done);
              worker.postMessage({ type: "run", id, code });
            }),
          close: () => close(),
          alive: () => dead === null,
          setupError: typeof m.setupError === "string" ? m.setupError : undefined,
        });
      } else if (m.type === "failed") close(m.error);
      else if (m.type === "crashed") close(crashMessage("Python", typeof m.error === "string" ? m.error : ""));
      else if (m.type === "result") {
        pending.get(m.id)?.(cleanResult(m.result));
        pending.delete(m.id);
      }
    };
    worker.postMessage({ type: "init", setupCode });
  });
}
