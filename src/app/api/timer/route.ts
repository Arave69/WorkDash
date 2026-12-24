import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { runningTimer } from "@/server/tasks/service";

export async function GET(): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ running: runningTimer(getDb()) }, { headers: { "Cache-Control": "no-store" } });
}
