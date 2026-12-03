import type { PyodideInterface } from "pyodide";
import { bootPython, PYODIDE_URL, runPython, type LoadPyodide } from "./pyodide-boot";

const out: string[] = [];
let py: Promise<{ py: PyodideInterface; setupError?: string }> | null = null;

const load: LoadPyodide = async (opts) => {
  const url = PYODIDE_URL;
  const mod: { loadPyodide: LoadPyodide } = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ url);
  return mod.loadPyodide(opts);
};

self.onmessage = async (e: MessageEvent<{ type: "init"; setupCode: string | null } | { type: "run"; id: number; code: string }>) => {
  const m = e.data;
  if (m.type === "init" && !py) {
    py = bootPython(self, load, m.setupCode, (line) => out.push(line));
    try {
      const { setupError } = await py;
      self.postMessage({ type: "ready", setupError });
    } catch (err) {
      self.postMessage({ type: "failed", error: err instanceof Error ? err.message : String(err) });
    }
  } else if (m.type === "run" && py) {
    self.postMessage({ type: "result", id: m.id, result: await runPython((await py).py, m.code, out) });
  }
};
