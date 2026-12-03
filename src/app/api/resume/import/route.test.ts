import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { createExperience } from "@/server/resume/service";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const { POST } = await import("./route");

const upload = (name: string, data: Buffer) => {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(data)]), name);
  return new Request("http://localhost:3000/api/resume/import", { method: "POST", body: form });
};
const docx = readFileSync(join(import.meta.dirname, "../../../../server/resume/fixtures/sample.docx"));

describe("POST /api/resume/import", () => {
  beforeEach(() => {
    jar.clear();
    process.env.SESSION_SECRET = "s".repeat(32);
  });
  const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));

  it("returns 401 without a session", async () => {
    expect((await POST(upload("cv.docx", docx))).status).toBe(401);
  });

  it("returns 400 with the reason for an unsupported file", async () => {
    await login();
    const res = await POST(upload("cv.txt", Buffer.from("hello")));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/PDF.*DOCX/);
  });

  it("returns the import prompt with the resume text and existing roles", async () => {
    await login();
    createExperience(db, { company: "OldCo", role: "Technician", startDate: "2018-01" });
    const res = await POST(upload("cv.docx", docx));
    expect(res.status).toBe(200);
    const { prompt } = await res.json();
    expect(prompt).toContain("Senior Data Engineer, Acme Manufacturing");
    expect(prompt).toContain("Technician at OldCo");
    expect(prompt).toContain("experience.create");
  });
});
