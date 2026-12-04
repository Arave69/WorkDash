// Worker-side half of the Python sandbox. Kept apart from pyodide.ts so the worker bundle never references itself.
import type { loadPyodide, PyodideInterface } from "pyodide";
import { errorResult, toResult, type Result } from "./result";

export type LoadPyodide = typeof loadPyodide;

export const PYODIDE_URL = "/vendor/pyodide/pyodide.mjs";
export const PYODIDE_INDEX = "/vendor/pyodide/";

/**
 * Worker globals that can reach the network (or other same-origin contexts).
 * Setup code is Claude-written from the web, so after the runtime and pandas
 * are loaded these go, before any setup or owner code runs: otherwise
 * `from js import fetch` could POST to /api/* with the owner's cookie.
 */
export const PY_LOCKDOWN = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "importScripts",
  "Worker",
  "SharedWorker",
  "BroadcastChannel",
  "caches",
  "indexedDB",
  "cookieStore",
  "navigator",
] as const;

/** Delete every PY_LOCKDOWN name from scope and its prototype chain; throw (fail closed) if any is still reachable. */
export function lockdown(scope: object): void {
  for (const name of PY_LOCKDOWN) {
    for (let o: object | null = scope; o; o = Object.getPrototypeOf(o)) {
      try {
        if (Object.prototype.hasOwnProperty.call(o, name)) delete (o as Record<string, unknown>)[name];
      } catch {
        // non-configurable: reported below
      }
    }
    if (name in scope) throw new Error(`Sandbox lockdown failed: ${name} is still reachable`);
  }
}

// Turns the last expression into JSON rows; a DataFrame keeps a non-default index as its first column.
const HELPERS = `
def __cc_result(v):
    import json, pandas as pd
    def cell(x):
        if x is None or isinstance(x, (bool, str)): return x
        if isinstance(x, int): return x if abs(x) < 2**53 else str(x)
        if isinstance(x, float): return x if x == x and abs(x) != float("inf") else str(x)
        return str(x)
    if isinstance(v, pd.Series): v = v.to_frame()
    if isinstance(v, pd.DataFrame):
        d = v.head(201).to_dict("split")
        cols, rows = [str(c) for c in d["columns"]], d["data"]
        if not isinstance(v.index, pd.RangeIndex):
            cols = [str(v.index.name or "")] + cols
            rows = [[i] + r for i, r in zip(d["index"], rows)]
        return json.dumps({"columns": cols, "rows": [[cell(x) for x in r] for r in rows]})
    if v is None: return json.dumps({"columns": [], "rows": []})
    return json.dumps({"columns": ["value"], "rows": [[repr(v)]]})
`;

/**
 * True when this context cannot compile JS from strings, i.e. the worker CSP
 * (no 'unsafe-eval', see next.config.ts) is in force. Without it, lab code could
 * reach import() via js.Function and send cookie-bearing requests.
 */
export function evalBlocked(): boolean {
  try {
    new Function("");
    return false;
  } catch (e) {
    return e instanceof EvalError;
  }
}

/**
 * Worker side: load runtime and pandas, lock the scope down, check the CSP,
 * then (only then) run setup code. Lockdown and CSP failures are fatal; a
 * setup error is returned so the lab stays usable.
 */
export async function bootPython(
  scope: object,
  load: LoadPyodide,
  setupCode: string | null,
  onStdout: (line: string) => void,
  cspInForce: () => boolean = evalBlocked,
): Promise<{ py: PyodideInterface; setupError?: string }> {
  const py = await load({ indexURL: PYODIDE_INDEX });
  await py.loadPackage(["pandas"]);
  await py.runPythonAsync(HELPERS);
  py.setStdout({ batched: onStdout });
  lockdown(scope);
  if (!cspInForce()) throw new Error("Sandbox CSP missing: refusing to run lab code");
  try {
    if (setupCode?.trim()) await py.runPythonAsync(setupCode);
    return { py };
  } catch (e) {
    return { py, setupError: e instanceof Error ? e.message : String(e) };
  }
}

/** Worker side: run owner code, return its last expression as rows plus captured stdout. */
export async function runPython(py: PyodideInterface, code: string, out: string[]): Promise<Result> {
  out.length = 0;
  try {
    const v = await py.runPythonAsync(code);
    const render = py.globals.get("__cc_result");
    const json: string = render(v);
    render.destroy();
    v?.destroy?.();
    const { columns, rows } = JSON.parse(json);
    return { ...toResult(columns, rows), stdout: out.join("\n") || undefined };
  } catch (e) {
    return errorResult(e, out.join("\n") || undefined);
  }
}

const reasonText = (r: unknown) => (r instanceof Error ? r.message : typeof r === "string" ? r : String(r ?? ""));

/**
 * Worker side: a fatal Pyodide error surfaces as an unhandled rejection (or an
 * uncaught error) and leaves the pending run unanswered, so tell the page.
 */
export function forwardCrashes(scope: EventTarget, post: (m: { type: "crashed"; error: string }) => void): void {
  scope.addEventListener("unhandledrejection", (e) => post({ type: "crashed", error: reasonText((e as PromiseRejectionEvent).reason) }));
  scope.addEventListener("error", (e) => post({ type: "crashed", error: reasonText((e as ErrorEvent).message) }));
}
