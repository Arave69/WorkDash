import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { labRequestSchema } from "@/server/lab/schemas";
import { generateLab } from "@/server/lab/service";

export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = labRequestSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    const i = body.error.issues[0];
    return Response.json({ error: `${i.path.join(".") || "request"}: ${i.message}` }, { status: 400 });
  }
  try {
    const lab = await generateLab(getDb(), body.data, { signal: req.signal });
    return Response.json({ id: lab.id });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
