import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CHARS = 30_000;

type Result = { ok: true; text: string } | { ok: false; error: string };

/** Pull plain text out of a resume file, locally. Nothing leaves the laptop here. */
export async function extractResumeText(buf: Buffer, filename: string): Promise<Result> {
  if (buf.length > MAX_BYTES) return { ok: false, error: "File is over 5 MB" };
  const ext = filename.toLowerCase().split(".").pop();
  if (ext !== "pdf" && ext !== "docx") return { ok: false, error: "Upload a PDF or DOCX file" };

  let raw: string;
  try {
    if (ext === "pdf") {
      const parser = new PDFParse({ data: new Uint8Array(buf) });
      try {
        raw = (await parser.getText()).text;
      } finally {
        await parser.destroy();
      }
    } else {
      raw = (await mammoth.extractRawText({ buffer: buf })).value;
    }
  } catch {
    return { ok: false, error: `Could not read this ${ext.toUpperCase()} file` };
  }

  // pdf-parse adds "-- 1 of 2 --" page markers; drop them with the blank lines.
  const text = raw
    .replace(/^-- \d+ of \d+ --$/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  if (!text) return { ok: false, error: "No text found; scanned PDFs are not supported" };
  return { ok: true, text: text.slice(0, MAX_CHARS) };
}
