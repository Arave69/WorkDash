"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
// Type-only: a value import would ship drizzle table definitions to the browser.
import type { CLOUDS, DIFFICULTIES, RUNTIMES, SCENARIO_TYPES } from "@/server/db/schema";
import { LoaderCircleIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const SCENARIO_LABEL: Record<(typeof SCENARIO_TYPES)[number], string> = {
  sql_optimize: "SQL optimization",
  etl_debug: "ETL debugging (Python)",
  architecture: "Architecture design",
  cost_spike: "Cloud cost spike",
  custom: "Custom",
};
const CLOUD_LABEL: Record<(typeof CLOUDS)[number], string> = { aws: "AWS", gcp: "GCP", azure: "Azure", none: "Cloud-agnostic" };
const RUNTIME_LABEL: Record<(typeof RUNTIMES)[number], string> = { sql: "SQL (DuckDB)", python: "Python (pandas)", text: "Written answer" };
const DIFFICULTY_LABEL: Record<(typeof DIFFICULTIES)[number], string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const keys = <K extends string>(r: Record<K, string>) => Object.keys(r) as K[];

const selectCls = "h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-sm";

export function LabForm() {
  const router = useRouter();
  const ctl = useRef<AbortController | null>(null);
  const [scenario, setScenario] = useState<(typeof SCENARIO_TYPES)[number]>("sql_optimize");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // onSubmit, not a form action: an action would reset the fields after every attempt.
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ctl.current) return; // one generation at a time
    const form = new FormData(e.currentTarget);
    ctl.current = new AbortController();
    setBusy(true);
    setMsg(null);
    const body = {
      scenarioType: scenario,
      cloud: form.get("cloud"),
      difficulty: form.get("difficulty"),
      ...(scenario === "custom" && { runtime: form.get("runtime"), topic: String(form.get("topic") ?? "") }),
    };
    try {
      const res = await fetch("/api/lab/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: ctl.current.signal,
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok && typeof j.id === "string") router.push(`/lab/${j.id}`);
      else setMsg(j.error ?? `Generation failed (${res.status})`);
    } catch (err) {
      setMsg(err instanceof DOMException && err.name === "AbortError" ? "Cancelled" : "Generation failed");
    } finally {
      ctl.current = null;
      setBusy(false);
      window.dispatchEvent(new Event("cc-claude-ran"));
    }
  }

  return (
    <form onSubmit={submit} aria-label="Generate a lab" className="grid gap-3 hud-panel p-4 sm:grid-cols-3">
      <Label className="grid gap-1 text-xs text-text-muted">
        Scenario
        <select name="scenarioType" value={scenario} onChange={(e) => setScenario(e.target.value as typeof scenario)} disabled={busy} className={selectCls}>
          {keys(SCENARIO_LABEL).map((s) => (
            <option key={s} value={s}>
              {SCENARIO_LABEL[s]}
            </option>
          ))}
        </select>
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted">
        Cloud
        <select name="cloud" defaultValue="aws" disabled={busy} className={selectCls}>
          {keys(CLOUD_LABEL).map((c) => (
            <option key={c} value={c}>
              {CLOUD_LABEL[c]}
            </option>
          ))}
        </select>
      </Label>
      <Label className="grid gap-1 text-xs text-text-muted">
        Difficulty
        <select name="difficulty" defaultValue="medium" disabled={busy} className={selectCls}>
          {keys(DIFFICULTY_LABEL).map((d) => (
            <option key={d} value={d}>
              {DIFFICULTY_LABEL[d]}
            </option>
          ))}
        </select>
      </Label>
      {scenario === "custom" && (
        <>
          <Label className="grid gap-1 text-xs text-text-muted">
            Runtime
            <select name="runtime" defaultValue="sql" disabled={busy} className={selectCls}>
              {keys(RUNTIME_LABEL).map((r) => (
                <option key={r} value={r}>
                  {RUNTIME_LABEL[r]}
                </option>
              ))}
            </select>
          </Label>
          <Label className="grid gap-1 text-xs text-text-muted sm:col-span-2">
            Topic
            <Input name="topic" required maxLength={300} disabled={busy} placeholder="e.g. Slowly changing dimensions in BigQuery" />
          </Label>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <Button type="submit" disabled={busy}>
          {busy ? <LoaderCircleIcon aria-hidden="true" className="animate-spin" /> : <PlusIcon aria-hidden="true" />}
          {busy ? "Generating…" : "Generate lab"}
        </Button>
        {busy && (
          <Button type="button" variant="ghost" onClick={() => ctl.current?.abort()}>
            Cancel
          </Button>
        )}
        <span role="status" className="text-sm text-text-muted">
          {busy ? "Claude is researching and writing the lab. This can take up to 5 minutes." : msg}
        </span>
      </div>
    </form>
  );
}
