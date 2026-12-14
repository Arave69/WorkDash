import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { MAX_SCREENSHOT_BYTES, addScreenshot } from "@/server/projects/screenshots";
import { screenshotCaption } from "@/server/projects/schemas";

const BAD_UPLOAD = "Upload a PNG, JPEG or WebP image up to 5 MB.";
const bad = () => Response.json({ error: BAD_UPLOAD }, { status: 400 });
// File plus multipart framing and a 200-character caption.
const MAX_BODY_BYTES = MAX_SCREENSHOT_BYTES + 64 * 1024;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // Refuse before formData() so an oversized or unsized (chunked) body is never buffered.
  const length = req.headers.get("content-length") ?? "";
  if (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES) return bad();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad();
  }
  const file = form.get("file");
  const caption = screenshotCaption.safeParse(form.get("caption"));
  if (!(file instanceof File) || !caption.success || file.size > MAX_SCREENSHOT_BYTES) return bad();

  const { id } = await params;
  try {
    const s = addScreenshot(getDb(), id, new Uint8Array(await file.arrayBuffer()), caption.data);
    return Response.json({ id: s.id }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "Project not found") return Response.json({ error: msg }, { status: 404 });
    if (msg === BAD_UPLOAD) return bad();
    throw e;
  }
}
