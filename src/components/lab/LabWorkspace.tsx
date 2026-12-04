"use client";

import { useEffect, useRef, useState } from "react";
import type { Lab } from "@/server/db/schema";
import type { Result } from "@/lib/sandbox/result";
import { useRouter } from "next/navigation";
import { resultSample } from "@/lib/sandbox/result";
import { labSession, type Runner } from "@/lib/sandbox/session";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CodeEditor } from "./CodeEditor";
import { ResultTable } from "./ResultTable";

const STARTER = {
  sql: "-- Write your query, then press Ctrl+Enter\n",
  python: "# Write Python (pandas is loaded); the last expression is shown. Ctrl+Enter runs.\n",
};

// Sandbox runtimes load only here, on demand.
const open = (runtime: "sql" | "python", setupCode: string | null, signal: AbortSignal): Promise<Runner> =>
  runtime === "sql"
    ? import("@/lib/sandbox/duckdb").then((m) => m.openSqlLab(setupCode, signal))
    : import("@/lib/sandbox/pyodide").then((m) => m.openPythonLab(setupCode, signal));

export function LabWorkspace({ labId, runtime, setupCode, solution }: { labId: string; runtime: Lab["runtime"]; setupCode: string | null; solution: string | null }) {
  const router = useRouter();
  const [code, setCode] = useState(solution ?? (runtime === "text" ? "" : STARTER[runtime])); // matches what the editor shows
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  // Starts, reuses and (after Stop, a crash or a failed start) drops the sandbox runner.
  const [session] = useState(() => labSession((signal) => open(runtime === "sql" ? "sql" : "python", setupCode, signal)));
  const running = useRef(false);

  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const reviewAbort = useRef<AbortController | null>(null);

  useEffect(() => () => session.stop(), [session]);

  async function submit() {
    if (reviewAbort.current) return;
    const ctl = (reviewAbort.current = new AbortController());
    setReviewing(true);
    setReviewError(null);
    try {
      const res = await fetch("/api/lab/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ labId, solution: code, resultSample: result ? resultSample(result) : "" }),
        signal: ctl.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Review failed (${res.status})`);
      router.refresh();
    } catch (e) {
      if (!ctl.signal.aborted) setReviewError(e instanceof Error ? e.message : String(e));
    } finally {
      reviewAbort.current = null;
      setReviewing(false);
    }
  }

  const submitBar = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={submit} disabled={reviewing || !code.trim() || (runtime !== "text" && code === STARTER[runtime])}>
        {reviewing ? "Reviewing… (can take a few minutes)" : "Submit for review"}
      </Button>
      {reviewing && (
        <Button variant="ghost" onClick={() => reviewAbort.current?.abort()}>
          Cancel
        </Button>
      )}
      {reviewError && (
        <span role="alert" className="text-sm text-danger">
          {reviewError}
        </span>
      )}
    </div>
  );

  if (runtime === "text") {
    return (
      <section aria-label="Your answer" className="space-y-2">
        <Textarea value={code} onChange={(e) => setCode(e.target.value)} rows={14} placeholder="Write your answer here." />
        {submitBar}
      </section>
    );
  }

  async function run() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setResult(null);
    try {
      setResult(
        await session.run(code, {
          onStarting: () => {
            setSetupError(null);
            setStatus(runtime === "python" ? "Starting Python and pandas (first run can take a while)…" : "Starting DuckDB…");
          },
          onSetupError: setSetupError, // shown once per start; the lab stays usable without the setup data
          onRunning: () => setStatus("Running…"),
        }),
      );
    } finally {
      running.current = false;
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <section aria-label="Workspace" className="hud-strip space-y-3 p-4">
      <CodeEditor lang={runtime} initial={solution ?? STARTER[runtime]} onChange={setCode} onRun={run} />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={run} disabled={busy}>
          {busy && <span aria-hidden className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
          Run
        </Button>
        {busy && (
          <Button variant="ghost" onClick={() => session.stop()}>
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
      {submitBar}
    </section>
  );
}
