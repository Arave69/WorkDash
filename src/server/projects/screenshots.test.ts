import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb, type Db } from "@/server/db/client";
import { projectScreenshots } from "@/server/db/schema";
import { buildContext } from "@/server/claude/context";
import { projectMarkdown } from "./export";
import { buildShareMessage } from "./share";
import { addEntry, createProject, deleteProject, getProject, startFrom } from "./service";
import {
  MAX_SCREENSHOT_BYTES,
  addScreenshot,
  deleteScreenshot,
  detectImage,
  getScreenshot,
  listScreenshots,
  screenshotPath,
  uploadsRoot,
} from "./screenshots";

let db: Db;
let dir: string;
beforeEach(() => {
  db = createDb(":memory:");
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "cc-uploads-"));
  process.env.UPLOADS_PATH = dir;
});
afterEach(() => {
  delete process.env.UPLOADS_PATH;
  fs.rmSync(dir, { recursive: true, force: true });
});

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const WEBP = [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")];
const bytes = (head: number[], size = head.length) => {
  const b = new Uint8Array(size);
  b.set(head);
  return b;
};
const projectDir = (projectId: string) => path.join(dir, "projects", projectId);
const filesIn = (projectId: string) => (fs.existsSync(projectDir(projectId)) ? fs.readdirSync(projectDir(projectId)) : []);

describe("detectImage", () => {
  it("recognises PNG, JPEG and WebP by magic bytes", () => {
    expect(detectImage(bytes(PNG))).toEqual({ mime: "image/png", ext: "png" });
    expect(detectImage(bytes(JPEG))).toEqual({ mime: "image/jpeg", ext: "jpg" });
    expect(detectImage(bytes(WEBP))).toEqual({ mime: "image/webp", ext: "webp" });
  });

  it("returns null for GIF, plain text and fewer than 12 bytes", () => {
    expect(detectImage(bytes([...Buffer.from("GIF89a")], 12))).toBeNull();
    expect(detectImage(new Uint8Array(Buffer.from("just some plain text")))).toBeNull();
    expect(detectImage(bytes(PNG.slice(0, 8), 11))).toBeNull();
  });
});

describe("addScreenshot", () => {
  it("uploadsRoot reads UPLOADS_PATH at call time", () => {
    expect(uploadsRoot()).toBe(dir);
  });

  it("accepts exactly MAX_SCREENSHOT_BYTES and refuses one byte more, writing nothing", () => {
    const p = createProject(db, { name: "P" });
    const ok = addScreenshot(db, p.id, bytes(PNG, MAX_SCREENSHOT_BYTES), null);
    expect(ok.size).toBe(MAX_SCREENSHOT_BYTES);
    expect(() => addScreenshot(db, p.id, bytes(PNG, MAX_SCREENSHOT_BYTES + 1), null)).toThrow("Upload a PNG, JPEG or WebP image up to 5 MB.");
    expect(listScreenshots(db, p.id)).toHaveLength(1);
    expect(filesIn(p.id)).toEqual([ok.fileName]);
  });

  it("refuses a non-image, writing nothing", () => {
    const p = createProject(db, { name: "P" });
    expect(() => addScreenshot(db, p.id, bytes([...Buffer.from("GIF89a")], 12), null)).toThrow("Upload a PNG, JPEG or WebP image up to 5 MB.");
    expect(listScreenshots(db, p.id)).toEqual([]);
    expect(filesIn(p.id)).toEqual([]);
  });

  it("writes the bytes at screenshotPath with the detected extension and a trimmed caption", () => {
    const p = createProject(db, { name: "P" });
    const data = bytes(JPEG, 64);
    data[40] = 7;
    const s = addScreenshot(db, p.id, data, "  Login page  ");
    expect(s).toMatchObject({ projectId: p.id, mime: "image/jpeg", size: 64, caption: "Login page" });
    expect(s.fileName).toMatch(/^[0-9A-Z]{26}\.jpg$/);
    expect(screenshotPath(s)).toBe(path.join(dir, "projects", p.id, s.fileName));
    expect(new Uint8Array(fs.readFileSync(screenshotPath(s)))).toEqual(data);
    expect(getScreenshot(db, s.id)).toEqual(s);
    expect(addScreenshot(db, p.id, bytes(WEBP), "   ").caption).toBeNull();
    expect(addScreenshot(db, p.id, bytes(PNG), null).caption).toBeNull();
    expect(() => addScreenshot(db, p.id, bytes(PNG), "x".repeat(201))).toThrow();
  });

  it("lists oldest first", () => {
    const p = createProject(db, { name: "P" });
    const a = addScreenshot(db, p.id, bytes(PNG), "a");
    const b = addScreenshot(db, p.id, bytes(PNG), "b");
    db.update(projectScreenshots).set({ createdAt: 1 }).where(eq(projectScreenshots.id, b.id)).run();
    expect(listScreenshots(db, p.id).map((s) => s.id)).toEqual([b.id, a.id]);
  });

  it("removes the written file when the insert fails", () => {
    const p = createProject(db, { name: "P" });
    db.run(sql`DROP TABLE project_screenshots`);
    expect(() => addScreenshot(db, p.id, bytes(PNG), null)).toThrow();
    expect(filesIn(p.id)).toEqual([]);
  });

  it("throws Project not found for an unknown project and writes nothing", () => {
    expect(() => addScreenshot(db, "no-such-id", bytes(PNG), null)).toThrow("Project not found");
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});

describe("deleting", () => {
  it("deleteScreenshot removes the row and the file, and tolerates a missing file", () => {
    const p = createProject(db, { name: "P" });
    const a = addScreenshot(db, p.id, bytes(PNG), null);
    const b = addScreenshot(db, p.id, bytes(PNG), null);
    deleteScreenshot(db, a.id);
    expect(getScreenshot(db, a.id)).toBeNull();
    expect(filesIn(p.id)).toEqual([b.fileName]);
    fs.rmSync(screenshotPath(b));
    deleteScreenshot(db, b.id);
    expect(listScreenshots(db, p.id)).toEqual([]);
    expect(() => deleteScreenshot(db, b.id)).toThrow("not found");
  });

  it("deleteProject removes the rows and the upload folder", () => {
    const p = createProject(db, { name: "P" });
    const keep = createProject(db, { name: "Other" });
    addScreenshot(db, p.id, bytes(PNG), null);
    const other = addScreenshot(db, keep.id, bytes(PNG), null);
    deleteProject(db, p.id, true);
    expect(db.select().from(projectScreenshots).all()).toEqual([other]);
    expect(fs.existsSync(projectDir(p.id))).toBe(false);
    expect(filesIn(keep.id)).toEqual([other.fileName]);
  });

  it("deleteProject works when the project has no upload folder", () => {
    const p = createProject(db, { name: "P" });
    expect(() => deleteProject(db, p.id, false)).not.toThrow();
  });
});

describe("never to Claude, Export or start-from", () => {
  it("keeps captions and file names out of shares, context and export", () => {
    const p = createProject(db, { name: "Visible", status: "in_progress" });
    addEntry(db, p.id, { kind: "outcome", text: "Shipped it" });
    addEntry(db, p.id, { kind: "learning", text: "Learned it" });
    const s = addScreenshot(db, p.id, bytes(PNG), "SECRET-CAPTION");
    const texts = [
      ...(["project.ask", "project.outcomes", "project.similar", "project.bullets"] as const).map(
        (kind) => buildShareMessage(db, { kind, id: p.id }, "Q?")?.text ?? "",
      ),
      buildContext(db, "2026-12-14"),
      projectMarkdown(getProject(db, p.id)!, { includeCode: true }),
    ];
    for (const t of texts) {
      expect(t).not.toContain("SECRET-CAPTION");
      expect(t).not.toContain(s.fileName);
    }
    const copy = startFrom(db, p.id, "Copy");
    expect(listScreenshots(db, copy.id)).toEqual([]);
  });
});
