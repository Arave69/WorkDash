import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { todayKL } from "@/lib/dates";
import { RadarBusyError, refreshRadar } from "@/server/radar/refresh";

export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await refreshRadar(getDb(), { today: todayKL(), signal: req.signal }));
  } catch (e) {
    if (e instanceof RadarBusyError) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
