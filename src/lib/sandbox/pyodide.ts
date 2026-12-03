import { errorResult, toResult, type Result } from "./result";

export { PY_LOCKDOWN, bootPython, evalBlocked, lockdown, type LoadPyodide } from "./pyodide-boot";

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

export type PythonLab = { run(code: string): Promise<Result>; close(): void; setupError?: string };
type FromWorker = { type: "ready"; setupError?: unknown } | { type: "failed"; error: string } | { type: "result"; id: number; result: Result };

/** Main side: Pyodide lives in a dedicated worker; Stop (close) terminates it, so a `while True` cannot freeze the page. */
export function openPythonLab(setupCode: string | null, signal?: AbortSignal): Promise<PythonLab> {
  const worker = new Worker(new URL("./pyodide.worker.ts", import.meta.url), { type: "module" });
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
    worker.onerror = (e) => close(e.message || "Python worker crashed");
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
          setupError: typeof m.setupError === "string" ? m.setupError : undefined,
        });
      } else if (m.type === "failed") close(m.error);
      else if (m.type === "result") {
        pending.get(m.id)?.(cleanResult(m.result));
        pending.delete(m.id);
      }
    };
    worker.postMessage({ type: "init", setupCode });
  });
}
