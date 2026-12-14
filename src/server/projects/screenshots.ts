import fs from "node:fs";
import path from "node:path";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { newId, projectScreenshots, projects, type ProjectScreenshot } from "@/server/db/schema";
import { screenshotCaption } from "./schemas";

export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const BAD_UPLOAD = "Upload a PNG, JPEG or WebP image up to 5 MB.";

/** Read at call time so tests can point it at a temp folder. */
export const uploadsRoot = () => process.env.UPLOADS_PATH || path.resolve("data/uploads");

const projectFolder = (projectId: string) => path.join(uploadsRoot(), "projects", projectId);

const starts = (b: Uint8Array, at: number, sig: number[]) => sig.every((v, i) => b[at + i] === v);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** Magic bytes only; the client's file name and MIME are never trusted. */
export function detectImage(bytes: Uint8Array): { mime: "image/png" | "image/jpeg" | "image/webp"; ext: "png" | "jpg" | "webp" } | null {
  if (bytes.length < 12) return null;
  if (starts(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", ext: "png" };
  if (starts(bytes, 0, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", ext: "jpg" };
  if (starts(bytes, 0, ascii("RIFF")) && starts(bytes, 8, ascii("WEBP"))) return { mime: "image/webp", ext: "webp" };
  return null;
}

/** Disk path built only from database values. */
export const screenshotPath = (s: ProjectScreenshot) => path.join(projectFolder(s.projectId), s.fileName);

export function addScreenshot(db: Db, projectId: string, bytes: Uint8Array, caption: string | null): ProjectScreenshot {
  const project = db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId)).get();
  if (!project) throw new Error("Project not found");
  const type = detectImage(bytes);
  if (!type || bytes.length > MAX_SCREENSHOT_BYTES) throw new Error(BAD_UPLOAD);
  const id = newId();
  const row = { id, projectId: project.id, fileName: `${id}.${type.ext}`, mime: type.mime, size: bytes.length, caption: screenshotCaption.parse(caption) };
  const file = path.join(projectFolder(project.id), row.fileName);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  try {
    return db.insert(projectScreenshots).values(row).returning().get();
  } catch (e) {
    fs.rmSync(file, { force: true, maxRetries: 3 }); // Windows: brief AV/indexer locks throw EBUSY; retry before failing after the row is gone
    throw e;
  }
}

export function listScreenshots(db: Db, projectId: string): ProjectScreenshot[] {
  return db
    .select()
    .from(projectScreenshots)
    .where(eq(projectScreenshots.projectId, projectId))
    .orderBy(asc(projectScreenshots.createdAt), asc(projectScreenshots.id))
    .all();
}

export function getScreenshot(db: Db, id: string): ProjectScreenshot | null {
  return db.select().from(projectScreenshots).where(eq(projectScreenshots.id, id)).get() ?? null;
}

export function deleteScreenshot(db: Db, id: string): void {
  const s = getScreenshot(db, id);
  if (!s) throw new Error(`Screenshot ${id} not found`);
  db.delete(projectScreenshots).where(eq(projectScreenshots.id, id)).run();
  fs.rmSync(screenshotPath(s), { force: true, maxRetries: 3 });
}

export function removeProjectUploads(projectId: string): void {
  fs.rmSync(projectFolder(projectId), { recursive: true, force: true, maxRetries: 3 });
}
