import { spawn } from "node:child_process";
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { ulid } from "ulid";
import type { ChatEffort, ChatModel, LimitWindow, PlanLimits } from "@/lib/claudeOptions";
import type { ClaudeMode } from "./protocol";

export type StreamEvent =
  | { type: "text"; delta: string }
  | { type: "usage"; limits: PlanLimits }
  | { type: "done"; sessionId: string | null; text: string; isError: boolean; error?: string };
type Done = Extract<StreamEvent, { type: "done" }>;

const CANCELLED = "Cancelled";
const WEB = "WebSearch,WebFetch";

export type RunChoice = { model?: ChatModel; effort?: ChatEffort };

export function buildArgs(opts: { mode: ClaudeMode; systemPromptFile: string; resumeId?: string | null } & RunChoice): string[] {
  const args = [
    "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
    "--strict-mcp-config", "--setting-sources=", "--system-prompt-file", opts.systemPromptFile,
    ...(opts.mode === "advice" ? ["--tools", ""] : ["--tools", WEB, "--allowedTools", WEB]),
  ];
  if (opts.model) args.push("--model", opts.model);
  if (opts.effort) args.push("--effort", opts.effort);
  if (opts.resumeId) args.push("--resume", opts.resumeId);
  return args;
}

type RawWindow = { utilization?: unknown; resetsAt?: unknown };
type Line = {
  type?: string;
  event?: { type?: string; delta?: { type?: string; text?: string } };
  is_error?: boolean;
  session_id?: string;
  result?: unknown;
  rate_limit_info?: { unifiedWindows?: { five_hour?: RawWindow; seven_day?: RawWindow } };
};

// utilization arrives as a 0-1 fraction
function toWindow(w: RawWindow | undefined): LimitWindow | undefined {
  if (typeof w?.utilization !== "number") return undefined;
  return { pct: Math.round(w.utilization * 100), resetsAt: typeof w.resetsAt === "number" ? w.resetsAt : null };
}

export function parseStreamLine(line: string): StreamEvent | null {
  let m: Line | null;
  try {
    m = JSON.parse(line);
  } catch {
    return null;
  }
  if (m?.type === "stream_event" && m.event?.type === "content_block_delta" && m.event.delta?.type === "text_delta") {
    return { type: "text", delta: m.event.delta.text ?? "" };
  }
  if (m?.type === "rate_limit_event") {
    const w = m.rate_limit_info?.unifiedWindows;
    const limits: PlanLimits = { fiveHour: toWindow(w?.five_hour), sevenDay: toWindow(w?.seven_day) };
    return limits.fiveHour || limits.sevenDay ? { type: "usage", limits } : null;
  }
  if (m?.type === "result") {
    const isError = !!m.is_error;
    const text = typeof m.result === "string" ? m.result : "";
    return { type: "done", sessionId: m.session_id ?? null, text, isError, ...(isError ? { error: text || "Claude returned an error" } : {}) };
  }
  return null;
}

function timeoutMs() {
  const n = Number(process.env.CLAUDE_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? n : 180000;
}

let last: { ok: boolean; at: number | null; error?: string } = { ok: true, at: null };
export const lastRunStatus = () => last;
let limits: PlanLimits | null = null;
export const lastPlanLimits = () => limits;

export function runClaude(opts: RunChoice & {
  mode: ClaudeMode;
  systemPrompt: string;
  prompt: string;
  resumeId?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number; // overrides CLAUDE_TIMEOUT_MS
  onEvent: (e: StreamEvent) => void;
  spawnImpl?: typeof spawn; // test seam
}): Promise<Done> {
  return new Promise((resolve) => {
    const file = path.join(tmpdir(), `cc-claude-${ulid()}.txt`);
    let settled = false;
    let child: ReturnType<typeof spawn> | undefined;
    let stopReason: string | null = null;
    let result: Done | null = null;
    let lastErr = "";

    const emit = (e: StreamEvent) => {
      try { opts.onEvent(e); } catch {} // a dead consumer (closed SSE) must not break the run
    };
    const finish = (d: Done) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
      try { unlinkSync(file); } catch {}
      // a user cancel says nothing about claude's health
      if (d.error !== CANCELLED) last = { ok: !d.isError, at: Date.now(), ...(d.error ? { error: d.error } : {}) };
      emit(d);
      resolve(d);
    };
    const fail = (error: string) => finish({ type: "done", sessionId: null, text: "", isError: true, error });
    const stop = (why: string) => {
      stopReason ??= why;
      child?.kill();
      // Windows may leave descendants holding the pipes, so `close` may never fire
      fail(why);
    };
    const onAbort = () => stop(CANCELLED);
    const timer = setTimeout(() => stop("Timed out"), opts.timeoutMs ?? timeoutMs());

    try {
      const cwd = path.join(process.cwd(), "data", "claude-cwd");
      mkdirSync(cwd, { recursive: true });
      writeFileSync(file, opts.systemPrompt);
      // turbopackIgnore: a local binary, not a project file to trace into the build
      child = (opts.spawnImpl ?? spawn)(/*turbopackIgnore: true*/ process.env.CLAUDE_BIN || "claude", buildArgs({ ...opts, systemPromptFile: file }), {
        cwd, shell: false, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
      });
    } catch (e) {
      return fail(`Could not start claude: ${(e as Error).message}`);
    }

    child.on("error", (e: NodeJS.ErrnoException) => fail(e.code === "ENOENT" ? "claude CLI not found" : `claude failed: ${e.message}`));
    child.stdin?.on("error", () => {}); // EPIPE if claude exits early; close handler reports it
    child.stderr?.on("data", (d) => {
      const l = String(d).trim().split(/\r?\n/).pop();
      if (l) lastErr = l;
    });
    createInterface({ input: child.stdout! }).on("line", (line) => {
      const ev = parseStreamLine(line);
      if (!ev) return;
      if (ev.type === "done") result = ev;
      else {
        if (ev.type === "usage") limits = ev.limits;
        emit(ev);
      }
    });
    child.on("close", (code) => {
      if (stopReason) return fail(stopReason);
      if (result) return finish(result);
      fail(`claude exited with code ${code}${lastErr ? `: ${lastErr}` : ""}`);
    });

    if (opts.signal?.aborted) return onAbort();
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdin?.end(opts.prompt);
  });
}
