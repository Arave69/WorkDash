import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signSession } from "@/server/auth/session";
import { createDb } from "@/server/db/client";
import { projectScreenshots } from "@/server/db/schema";
import { createProject } from "@/server/projects/service";
import { MAX_SCREENSHOT_BYTES, addScreenshot, getScreenshot, screenshotPath } from "@/server/projects/screenshots";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("REDIRECT"); } }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
const db = createDb(":memory:");
vi.mock("@/server/db/client", async (orig) => ({ ...(await orig<object>()), getDb: () => db }));

const { POST: upload } = await import("./[id]/screenshots/route");
const { GET: serve } = await import("./screenshots/[id]/route");
const { deleteScreenshotAction } = await import("@/server/projects/actions");

const BAD = { error: "Upload a PNG, JPEG or WebP image up to 5 MB." };
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (size = 64) => {
  const b = new Uint8Array(size).map((_, i) => i % 251);
  b.set(PNG);
  return b;
};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

/** A multipart request with the Content-Length a browser would send (Request alone sets none). */
async function form(fields: Record<string, string | Blob>, headers: Record<string, string> = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v as string);
  const encoded = new Response(fd);
  const body = new Uint8Array(await encoded.arrayBuffer());
  return new Request("http://x/", {
    method: "POST",
    body,
    headers: { "content-type": encoded.headers.get("content-type")!, "content-length": String(body.byteLength), ...headers },
  });
}

let dir: string;
beforeEach(() => {
  jar.clear();
  revalidatePath.mockClear();
  db.delete(projectScreenshots).run();
  process.env.SESSION_SECRET = "s".repeat(32);
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-uploads-"));
  process.env.UPLOADS_PATH = dir;
});
afterEach(() => {
  vi.restoreAllMocks();
  delete process.env.UPLOADS_PATH;
  fs.rmSync(dir, { recursive: true, force: true });
});
const login = async () => jar.set("cc_session", await signSession("s".repeat(32), Date.now()));
const filesOnDisk = () => fs.readdirSync(dir, { recursive: true }).filter((f) => path.extname(String(f)));
const rowCount = () => db.select().from(projectScreenshots).all().length;

describe("POST /api/projects/[id]/screenshots", () => {
  it("401s without a session and never reads the body", async () => {
    const p = createProject(db, { name: "P" });
    const req = await form({ file: new File([png()], "a.png") });
    const res = await upload(req, ctx(p.id));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
    expect(req.bodyUsed).toBe(false);
  });

  it("201s a small PNG; GET then serves the same bytes with safe headers", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const bytes = png(300);
    const res = await upload(await form({ file: new File([bytes], "shot.png", { type: "text/plain" }), caption: "  hi  " }), ctx(p.id));
    expect(res.status).toBe(201);
    const { id } = await res.json();
    const row = getScreenshot(db, id)!;
    expect(row).toMatchObject({ projectId: p.id, mime: "image/png", size: 300, caption: "hi" });

    const got = await serve(new Request("http://x/"), ctx(id));
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(got.headers.get("x-content-type-options")).toBe("nosniff");
    expect(got.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(bytes);
  });

  it("201s without a caption field and stores null", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const res = await upload(await form({ file: new File([png()], "a.png") }), ctx(p.id));
    expect(res.status).toBe(201);
    expect(getScreenshot(db, (await res.json()).id)!.caption).toBeNull();
  });

  it("404s an unknown project and writes nothing", async () => {
    await login();
    const res = await upload(await form({ file: new File([png()], "a.png") }), ctx("nope"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Project not found" });
    expect(filesOnDisk()).toEqual([]);
  });

  it("404s a traversal-shaped project id without writing outside the uploads folder", async () => {
    await login();
    const res = await upload(await form({ file: new File([png()], "a.png") }), ctx("../../x"));
    expect(res.status).toBe(404);
    expect(filesOnDisk()).toEqual([]);
  });

  it("400s a .png-named text file", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const res = await upload(await form({ file: new File(["hello, not an image at all"], "a.png", { type: "image/png" }) }), ctx(p.id));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(BAD);
    expect(rowCount()).toBe(0);
    expect(filesOnDisk()).toEqual([]);
  });

  it("400s a missing file, a string in the file field and an unparseable body", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    for (const req of [
      await form({ caption: "x" }),
      await form({ file: "not a file" }),
      new Request("http://x/", { method: "POST", body: "garbage", headers: { "content-type": "multipart/form-data; boundary=zz", "content-length": "7" } }),
    ]) {
      const res = await upload(req, ctx(p.id));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual(BAD);
    }
  });

  it("400s a caption over 200 characters (or a file in the caption field) before touching disk", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    for (const caption of ["a".repeat(201), new File(["x"], "c.txt")]) {
      const res = await upload(await form({ file: new File([png()], "a.png"), caption }), ctx(p.id));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual(BAD);
    }
    expect(rowCount()).toBe(0);
    expect(filesOnDisk()).toEqual([]);
    const ok = await upload(await form({ file: new File([png()], "a.png"), caption: "a".repeat(200) }), ctx(p.id));
    expect(ok.status).toBe(201);
  });

  it("400s a missing, non-numeric or too-large Content-Length without reading the body", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const base = await form({ file: new File([png()], "a.png") });
    const variants: Array<string | null> = [null, "", "abc", "-1", "1e3", String(MAX_SCREENSHOT_BYTES + 64 * 1024 + 1)];
    for (const len of variants) {
      const headers = new Headers(base.headers);
      if (len === null) headers.delete("content-length");
      else headers.set("content-length", len);
      const req = new Request("http://x/", { method: "POST", body: await base.clone().arrayBuffer(), headers });
      const res = await upload(req, ctx(p.id));
      expect(res.status, `content-length ${len}`).toBe(400);
      expect(await res.json()).toEqual(BAD);
      expect(req.bodyUsed).toBe(false);
    }
    expect(rowCount()).toBe(0);
  });

  it("400s a file over 5 MB (inside the Content-Length allowance) without reading its bytes", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const req = await form({ file: new File([png(MAX_SCREENSHOT_BYTES + 1)], "big.png") });
    expect(Number(req.headers.get("content-length"))).toBeLessThanOrEqual(MAX_SCREENSHOT_BYTES + 64 * 1024);
    const ab = vi.spyOn(Blob.prototype, "arrayBuffer");
    const by = vi.spyOn(Blob.prototype, "bytes");
    const res = await upload(req, ctx(p.id));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual(BAD);
    expect(ab).not.toHaveBeenCalled();
    expect(by).not.toHaveBeenCalled();
    expect(rowCount()).toBe(0);
  });

  it("accepts a file of exactly 5 MB", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const res = await upload(await form({ file: new File([png(MAX_SCREENSHOT_BYTES)], "max.png") }), ctx(p.id));
    expect(res.status).toBe(201);
  });
});

describe("GET /api/projects/screenshots/[id]", () => {
  it("401s without a session, even for a real screenshot", async () => {
    const p = createProject(db, { name: "P" });
    const s = addScreenshot(db, p.id, png(), null);
    const res = await serve(new Request("http://x/"), ctx(s.id));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("404s an unknown id and traversal-shaped ids", async () => {
    await login();
    fs.writeFileSync(path.join(dir, "x"), "secret");
    for (const id of ["nope", "..%2F..%2Fx", "../../x", "..\\..\\x"]) {
      expect((await serve(new Request("http://x/"), ctx(id))).status, id).toBe(404);
    }
  });

  it("404s a row whose file is gone from disk", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const s = addScreenshot(db, p.id, png(), null);
    fs.rmSync(screenshotPath(s));
    const res = await serve(new Request("http://x/"), ctx(s.id));
    expect(res.status).toBe(404);
  });
});

describe("deleteScreenshotAction", () => {
  it("redirects without a session and deletes nothing", async () => {
    const p = createProject(db, { name: "P" });
    const s = addScreenshot(db, p.id, png(), null);
    await expect(deleteScreenshotAction(s.id)).rejects.toThrow("REDIRECT");
    expect(getScreenshot(db, s.id)).not.toBeNull();
    expect(fs.existsSync(screenshotPath(s))).toBe(true);
  });

  it("deletes the row and file, then revalidates the project page", async () => {
    await login();
    const p = createProject(db, { name: "P" });
    const s = addScreenshot(db, p.id, png(), null);
    await deleteScreenshotAction(s.id);
    expect(getScreenshot(db, s.id)).toBeNull();
    expect(fs.existsSync(screenshotPath(s))).toBe(false);
    expect(revalidatePath).toHaveBeenCalledWith("/projects/[id]", "page");
  });

  it("rejects an empty id", async () => {
    await login();
    await expect(deleteScreenshotAction("")).rejects.toThrow();
  });
});
