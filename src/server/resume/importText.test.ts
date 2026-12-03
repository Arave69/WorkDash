import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { extractResumeText } from "./importText";

// One blank page, no text layer: what a scanned resume looks like to a parser.
const EMPTY_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);

describe("extractResumeText", () => {
  it("rejects files over 5 MB", async () => {
    const r = await extractResumeText(Buffer.alloc(5 * 1024 * 1024 + 1), "cv.pdf");
    expect(r).toEqual({ ok: false, error: expect.stringContaining("5 MB") });
  });

  it("rejects unsupported extensions", async () => {
    const r = await extractResumeText(Buffer.from("hello"), "cv.txt");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/PDF.*DOCX/);
  });

  it("rejects empty text", async () => {
    const r = await extractResumeText(EMPTY_PDF, "scan.pdf");
    expect(r).toEqual({ ok: false, error: "No text found; scanned PDFs are not supported" });
  });

  it("extracts docx text", async () => {
    const buf = readFileSync(join(import.meta.dirname, "fixtures", "sample.docx"));
    const r = await extractResumeText(buf, "Resume.DOCX");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.text).toContain("Senior Data Engineer, Acme Manufacturing");
  });

  it("reports an unreadable file instead of throwing", async () => {
    const r = await extractResumeText(Buffer.from("not really a pdf"), "cv.pdf");
    expect(r.ok).toBe(false);
  });
});
