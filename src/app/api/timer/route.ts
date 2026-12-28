import { todayKL } from "@/lib/dates";
import { hasSession } from "@/server/auth/require";
import { dayState } from "@/server/day/marks";
import { getDb } from "@/server/db/client";
import { runningTimer } from "@/server/tasks/service";

export async function GET(): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();
  return Response.json({ running: runningTimer(db), day: dayState(db, todayKL()) }, { headers: { "Cache-Control": "no-store" } });
}
