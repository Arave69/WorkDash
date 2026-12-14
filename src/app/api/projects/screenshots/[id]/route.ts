import fs from "node:fs/promises";
import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { getScreenshot, screenshotPath } from "@/server/projects/screenshots";

/** Screenshots may be client-NDA images: served only to a signed-in session, never cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const row = getScreenshot(getDb(), id);
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });

  let bytes: Buffer;
  try {
    bytes = await fs.readFile(screenshotPath(row)); // path from DB values only
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return Response.json({ error: "Not found" }, { status: 404 });
    throw e;
  }
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": row.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}
