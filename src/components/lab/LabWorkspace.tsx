"use client";

import { useEffect, useRef, useState } from "react";
import type { Lab } from "@/server/db/schema";
import { errorResult, type Result } from "@/lib/sandbox/result";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CodeEditor } from "./CodeEditor";
import { ResultTable } from "./ResultTable";

type Runner = { run(code: string): Promise<Result>; close(): void; setupError?: string };

const STARTER = {
  sql: "-- Write your query, then press Ctrl+Enter\n",
  python: "# Write Python (pandas is loaded); the last expression is shown. Ctrl+Enter runs.\n",
};

// Sandbox runtimes load only here, on demand.
const open = (runtime: "sql" | "python", setupCode: string | null, signal: AbortSignal): Promise<Runner> =>
  runtime === "sql"
    ? import("@/lib/sandbox/duckdb").then((m) => m.openSqlLab(setupCode, signal))
    : import("@/lib/sandbox/pyodide").then((m) => m.openPythonLab(setupCode, signal));

export function LabWorkspace({ runtime, setupCode }: { runtime: Lab["runtime"]; setupCode: string | null }) {
  const [code, setCode] = useState(runtime === "text" ? "" : STARTER[runtime]); // matches what the editor shows
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const lab = useRef<Promise<Runner> | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const running = useRef(false);

  useEffect(() => () => ctl.current?.abort(), []);

  if (runtime === "text") {
    return (
      <section aria-label="Your answer" className="space-y-2">
        <Textarea value={code} onChange={(e) => setCode(e.target.value)} rows={14} placeholder="Write your answer here." />
      </section>
    );
  }

  async function run() {
    if (running.current || runtime === "text") return;
    running.current = true;
    setBusy(true);
    setResult(null);
    try {
      if (!lab.current) {
        ctl.current = new AbortController();
        setSetupError(null);
        setStatus(runtime === "python" ? "Starting Python and pandas (first run can take a while)…" : "Starting DuckDB…");
        lab.current = open(runtime, setupCode, ctl.current.signal).then(
          (r) => {
            // Shown once per start; the lab stays usable without the setup data.
            if (r.setupError) setSetupError(r.setupError);
            return r;
          },
          (e) => {
            throw new Error(`Could not start the lab: ${e instanceof Error ? e.message : String(e)}`);
          },
        );
      }
      const runner = await lab.current;
      setStatus("Running…");
      setResult(await runner.run(code));
    } catch (e) {
      lab.current = null;
      setResult(errorResult(e));
    } finally {
      running.current = false;
      setBusy(false);
      setStatus(null);
    }
  }

  function stop() {
    ctl.current?.abort(); // terminates the worker; the next Run starts a fresh one
    lab.current = null;
  }

  return (
    <section aria-label="Workspace" className="space-y-3">
      <CodeEditor lang={runtime} initial={STARTER[runtime]} onChange={setCode} onRun={run} />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={run} disabled={busy}>
          {busy && <span aria-hidden className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
          Run
        </Button>
        {busy && (
          <Button variant="ghost" onClick={stop}>
            Stop
          </Button>
        )}
        <span role="status" className="text-sm text-text-muted">
          {status ?? "Ctrl+Enter runs. Code runs offline in your browser."}
        </span>
      </div>
      {setupError && (
        <pre role="alert" className="whitespace-pre-wrap break-words rounded-md bg-surface-2 p-2 text-xs text-danger">
          {`The lab's setup code failed, so its data may be missing:\n${setupError}`}
        </pre>
      )}
      {result && <ResultTable result={result} />}
    </section>
  );
}
