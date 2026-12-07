import { execFile } from "node:child_process";
import { hasSession } from "@/server/auth/require";
import { lastPlanLimits, lastRunStatus } from "@/server/claude/run";

let cached: { at: number; installed: boolean } | null = null;

function probe(): Promise<boolean> {
  return new Promise((resolve) => {
    // turbopackIgnore: a local binary, not a project file to trace into the build
    execFile(/*turbopackIgnore: true*/ process.env.CLAUDE_BIN || "claude", ["--version"], { timeout: 3000, windowsHide: true }, (err) => resolve(!err));
  });
}

export async function GET(): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!cached || Date.now() - cached.at > 60_000) cached = { at: Date.now(), installed: await probe() };
  return Response.json({ installed: cached.installed, lastRun: lastRunStatus(), limits: lastPlanLimits() });
}
