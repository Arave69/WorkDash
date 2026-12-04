import { z } from "zod";
import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { todayKL } from "@/lib/dates";
import { LabBusyError, getLab, reviewLab } from "@/server/lab/service";

const bodySchema = z.object({ labId: z.string().min(1), solution: z.string().max(20000), resultSample: z.string().max(4000) });

export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    const i = body.error.issues[0];
    return Response.json({ error: `${i.path.join(".") || "request"}: ${i.message}` }, { status: 400 });
  }
  const db = getDb();
  if (!getLab(db, body.data.labId)) return Response.json({ error: "Lab not found" }, { status: 404 });
  try {
    await reviewLab(db, { ...body.data, today: todayKL(), signal: req.signal });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof LabBusyError) return Response.json({ error: e.message }, { status: 409 });
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
