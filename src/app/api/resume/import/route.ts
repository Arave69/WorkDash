import { hasSession } from "@/server/auth/require";
import { getDb } from "@/server/db/client";
import { RESUME_IMPORT_PROMPT } from "@/server/claude/prompts";
import { extractResumeText } from "@/server/resume/importText";
import { listExperiences } from "@/server/resume/service";

/**
 * Extracts resume text locally and returns the chat prompt for it. The client
 * sends that prompt through the normal chat route (advice mode, no tools).
 */
export async function POST(req: Request): Promise<Response> {
  if (!(await hasSession())) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return Response.json({ error: "Upload a PDF or DOCX file" }, { status: 400 });
  }
  if (!(file instanceof File)) return Response.json({ error: "Upload a PDF or DOCX file" }, { status: 400 });

  const r = await extractResumeText(Buffer.from(await file.arrayBuffer()), file.name);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });

  const roles = listExperiences(getDb()).map((e) => `${e.role} at ${e.company}`);
  return Response.json({ prompt: RESUME_IMPORT_PROMPT(r.text, roles) });
}
