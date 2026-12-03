import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { acceptSuggestion } from "@/server/suggestions/apply";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const result = acceptSuggestion(getDb(), id, Date.now());
  return result ? Response.json(result) : Response.json({ error: "Not found" }, { status: 404 });
}
