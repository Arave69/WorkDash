import type { PyodideInterface } from "pyodide";
import { bootPython, forwardCrashes, PYODIDE_URL, runPython, type LoadPyodide } from "./pyodide-boot";

const out: string[] = [];
let py: Promise<{ py: PyodideInterface; setupError?: string }> | null = null;
const post = (m: unknown) => self.postMessage(m);

forwardCrashes(self, post);

const load: LoadPyodide = async (opts) => {
  const url = PYODIDE_URL;
  const mod: { loadPyodide: LoadPyodide } = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ url);
  const pyodide = await mod.loadPyodide(opts);
  // Pyodide's own fatal-error hook (internal API); the unhandledrejection listener is the backstop.
  const api = (pyodide as unknown as { _api?: { on_fatal?: (e: unknown) => void } })._api;
  if (api) api.on_fatal = (e) => post({ type: "crashed", error: e instanceof Error ? e.message : String(e) });
  return pyodide;
};

self.onmessage = async (e: MessageEvent<{ type: "init"; setupCode: string | null } | { type: "run"; id: number; code: string }>) => {
  const m = e.data;
  if (m.type === "init" && !py) {
    py = bootPython(self, load, m.setupCode, (line) => out.push(line));
    try {
      const { setupError } = await py;
      post({ type: "ready", setupError });
    } catch (err) {
      post({ type: "failed", error: err instanceof Error ? err.message : String(err) });
    }
  } else if (m.type === "run" && py) {
    post({ type: "result", id: m.id, result: await runPython((await py).py, m.code, out) });
  }
};
