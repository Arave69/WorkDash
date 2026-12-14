# Projects phase 4: Screenshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner attach PNG, JPEG and WebP screenshots, each with an optional caption, to a project. The files stay on disk under `data/`, are served only to a signed-in session, are deleted with the project, and never reach Claude or Export.

**Architecture:** A new `project_screenshots` table (migration `0005`) holds one row per file. A new service `src/server/projects/screenshots.ts` detects the image type from magic bytes, writes the file, and deletes files. Two route handlers do the work: `POST /api/projects/[id]/screenshots` uploads (multipart, so the server-action body limit doesn't apply) and `GET /api/projects/screenshots/[id]` serves a file. A server action deletes one screenshot. Screenshots are **not** added to `ProjectDetail`: the project page loads them separately, so `share.ts`, `export.ts` and `context.ts`, which all read `getProject`, cannot pick them up.

**Tech Stack:** Next.js 16 App Router route handlers, React 19, TypeScript, Tailwind 4, Drizzle on better-sqlite3, zod, Vitest, Node `fs`.

**Spec:** `docs/superpowers/specs/2026-12-08-projects-design.md`. Phase 4 is "Screenshots" under Phases. The binding section is "Screenshots (last phase)". The project page puts Screenshots last, after Tasks.

## Global Constraints

- Files go under `data/uploads/projects/<projectId>/<ulid>.<ext>`. The upload root is `process.env.UPLOADS_PATH`, defaulting to `path.resolve("data/uploads")`, so tests and the browser check use a temporary folder.
- Accepted types are PNG, JPEG and WebP, **checked by magic bytes**. The client's file name and MIME type are ignored. The extension (`png`, `jpg`, `webp`) and the served `Content-Type` come from the detected type.
  - PNG: `89 50 4E 47 0D 0A 1A 0A`.
  - JPEG: `FF D8 FF`.
  - WebP: `RIFF` at bytes 0–3 and `WEBP` at bytes 8–11.
- Size limit: at most 5 MB each (`5 * 1024 * 1024` bytes). Caption: optional, trimmed, at most 200 characters, and a blank caption is stored as null.
- Files are served only by an authenticated route handler: `hasSession()`, else 401. Response headers: `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
- Disk paths are built **only** from database values (the project row's `id` and the generated `fileName`), never from request strings. `idInput` is just `z.string().min(1)`, so a raw id must never reach `path.join`.
- Deleting a project deletes its screenshot rows (FK cascade) and its upload folder. Deleting a screenshot deletes its row and its file.
- Screenshots and their captions are never sent to Claude, and Export does not include them.
- Schema changes are additive only: one new table, made with `npm run db:generate`. The owner backs up the database before going live.
- Writes go through `requireSession()` (actions) or `hasSession()` (routes), with zod validation. Services take a `Db` and are tested against `createDb(":memory:")`.
- No new npm packages. Keep LF line endings. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never run `npm run build` in the owner's folder or touch port 3000. The browser check runs from this worktree on port 3002, with a throwaway `DATABASE_PATH` and `UPLOADS_PATH`.

## Review Focus

1. **A text file or a GIF renamed to `.png`.** It must be refused with 400 "Upload a PNG, JPEG or WebP image up to 5 MB.", and no file or row is written. (Task 1 and Task 2 tests.)
2. **Exactly 5 MB versus 5 MB plus one byte.** The first is accepted and the second refused. (Task 1 test.)
3. **The project is deleted, or never existed, at upload time.** The upload answers 404 and leaves no orphan file. If the insert fails after the file is written, the file is removed. (Task 1 and Task 2 tests.)
4. **A screenshot id like `../../x` in the GET URL.** It finds no row and answers 404, and no path is built from it. (Task 2 test.)
5. **A project with captioned screenshots, sent to Claude, exported, and copied with "Start a project like this".** Neither the caption nor the file name appears in any share message, the context or the Export markdown, and start-from copies no screenshots. (Task 1 tests.)

---

### Task 1: Table, migration and screenshot service

**Files:**
- Modify: `src/server/db/schema.ts` (add `projectScreenshots`, export `ProjectScreenshot`)
- Create: `drizzle/0005_*.sql` and the updated `drizzle/meta/*`, via `npm run db:generate`
- Create: `src/server/projects/screenshots.ts`
- Create: `src/server/projects/screenshots.test.ts`
- Modify: `src/server/projects/service.ts` (`deleteProject` also removes the upload folder)

**Interfaces:**
- Consumes: `projects`, `newId`, `Db`, `getProject`, `buildShareMessage` (`share.ts`), `projectMarkdown` (`export.ts`), `buildContext` (`src/server/claude/context.ts`), `startFrom`.
- Produces:
  - The table `project_screenshots`:
    - `id` (ulid)
    - `project_id` (FK `projects.id`, on delete cascade, not null)
    - `file_name` (text, not null, `<ulid>.<ext>`)
    - `mime` (text enum `image/png` | `image/jpeg` | `image/webp`, not null)
    - `size` (integer, not null)
    - `caption` (text, nullable)
    - timestamps
    - an index on `project_id`
  - `MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024`.
  - `uploadsRoot(): string`, which reads `UPLOADS_PATH` at call time.
  - `detectImage(bytes: Uint8Array): { mime: "image/png" | "image/jpeg" | "image/webp"; ext: "png" | "jpg" | "webp" } | null`.
  - `addScreenshot(db, projectId: string, bytes: Uint8Array, caption: string | null): ProjectScreenshot`.
    - It throws `Error("Project not found")` for an unknown project, and `Error("Upload a PNG, JPEG or WebP image up to 5 MB.")` for a bad type or size.
    - It writes the file, then inserts the row. If the insert throws, it removes the file and rethrows.
  - `listScreenshots(db, projectId): ProjectScreenshot[]`, oldest first.
  - `getScreenshot(db, id): ProjectScreenshot | null`.
  - `screenshotPath(s: ProjectScreenshot): string` = `path.join(uploadsRoot(), "projects", s.projectId, s.fileName)`.
  - `deleteScreenshot(db, id): void` deletes the row and the file. A missing file is ignored; an unknown id throws "not found".
  - `removeProjectUploads(projectId: string): void` removes the project's folder, and is a no-op if the folder is missing.
- `deleteProject` calls `removeProjectUploads(id)` after the row is deleted.

- [ ] **Step 1: Write the failing tests in `screenshots.test.ts`.** Set `process.env.UPLOADS_PATH` to a `fs.mkdtempSync` folder in `beforeEach` and remove it in `afterEach`.
  - `detectImage` recognises minimal PNG, JPEG and WebP headers. It returns null for a GIF header (`GIF89a`), for plain text, and for fewer than 12 bytes.
  - `addScreenshot` accepts exactly `MAX_SCREENSHOT_BYTES` (a PNG header padded with zeros) and refuses `MAX_SCREENSHOT_BYTES + 1`. When it refuses, nothing is written to disk and no row is added.
  - `addScreenshot` writes the file at `screenshotPath(row)`. The bytes match, the extension comes from the detected type, and the caption is trimmed, with blank stored as null.
  - `addScreenshot` for an unknown project throws "Project not found" and writes nothing.
  - `deleteScreenshot` removes the row and the file, and works when the file is already gone.
  - `deleteProject` removes the rows (cascade) and the project's upload folder.
  - **Never to Claude, Export or start-from.** On a visible project with a screenshot captioned `SECRET-CAPTION`, none of the following contains `SECRET-CAPTION` or the screenshot's `fileName`: `buildShareMessage` for `project.ask`, `project.outcomes`, `project.similar` and `project.bullets`; `buildContext(db, today)`; `projectMarkdown(getProject(...), { includeCode: true })`. `startFrom` creates a project with no screenshots.
- [ ] **Step 2: Run** `npx vitest run src/server/projects/screenshots.test.ts`. Expected: FAIL.
- [ ] **Step 3: Add the table, run `npm run db:generate`, check that the SQL only creates the new table and index, and implement the service.**
- [ ] **Step 4: Run** `npx vitest run src/server/projects`, then `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `Screenshots: table, migration and file service`.

### Task 2: Upload and serve routes, delete action

**Files:**
- Create: `src/app/api/projects/[id]/screenshots/route.ts` (POST)
- Create: `src/app/api/projects/screenshots/[id]/route.ts` (GET)
- Modify: `src/server/projects/actions.ts` (add `deleteScreenshotAction`)
- Modify: `src/app/api/routes.test.ts` (or create `src/app/api/projects/screenshots.test.ts` that follows its mocking pattern)

**Interfaces:**
- Consumes: Task 1's service; `hasSession`, `requireSession`; `getDb`; `idInput`. Read `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` first.
- Produces:
  - **POST `/api/projects/<id>/screenshots`**: a multipart form with `file` (required) and `caption` (optional).
    - No session: 401 `{ error: "Unauthorized" }`.
    - Unparseable form or no file: 400 `{ error: "Upload a PNG, JPEG or WebP image up to 5 MB." }`.
    - Caption over 200 characters: 400 with that same message.
    - Unknown project: 404 `{ error: "Project not found" }`.
    - Bad type or size: 400 with the message above.
    - Success: 201 `{ id }`.
    - Check `file.size > MAX_SCREENSHOT_BYTES` before reading the bytes.
  - **GET `/api/projects/screenshots/<id>`**:
    - No session: 401.
    - Unknown id or missing file: 404.
    - Success: 200 with the file bytes, `Content-Type` from the row's `mime`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store`.
  - `deleteScreenshotAction(id: string): Promise<void>`: `requireSession`, then `deleteScreenshot`, then revalidate `/projects/[id]`.

- [ ] **Step 1: Write the failing route tests**, with `UPLOADS_PATH` set to a temporary folder and a session cookie as in `routes.test.ts`:
  - POST: 401 without a session; 404 for an unknown project; 400 for a `.png`-named text file; 201 for a small PNG, after which the row exists and GET returns the same bytes with `image/png` and `nosniff`.
  - GET: 401 without a session; 404 for `..%2F..%2Fx` and for an unknown id.
- [ ] **Step 2: Run them. Expected: FAIL.**
- [ ] **Step 3: Implement both routes and the action.**
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `Screenshots: authenticated upload and serve routes, delete action`.

### Task 3: Screenshots panel on the project page

**Files:**
- Create: `src/components/projects/ProjectScreenshots.tsx`
- Modify: `src/app/(dashboard)/projects/[id]/page.tsx`

**Interfaces:**
- Consumes: `listScreenshots` (Task 1), `POST /api/projects/<id>/screenshots`, `GET /api/projects/screenshots/<id>`, `deleteScreenshotAction` (Task 2).
- Produces:
  - `ProjectScreenshots({ projectId, shots: { id: string; caption: string | null }[] })`, a client component, rendered as the last `HudPanel`, "Screenshots", with an image icon and a `tag` showing the count.
  - **Grid:** images use `src="/api/projects/screenshots/<id>"`, `loading="lazy"`, and `alt` set to the caption or "Screenshot". Each image links to the full image in a new tab. The caption shows under the image. Each has a Delete button, which asks "Delete this screenshot?" and then calls `deleteScreenshotAction` followed by `router.refresh()`.
  - **Upload form:** a file input with `accept="image/png,image/jpeg,image/webp"`, a caption input (`maxLength` 200) and an Upload button. It uses `onSubmit` with `preventDefault` and posts a `FormData` with `fetch`.
    - Before sending, it refuses files over 5 MB with the message.
    - It shows the server's `error` text on failure and keeps the caption.
    - On success it clears both fields and calls `router.refresh()`.
  - **Empty state:** "No screenshots yet."
  - **Layout:** at 375px wide the grid is 2 columns, with no sideways scroll.

- [ ] **Step 1: Build the component and wire the page**, passing ids and captions only.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `Screenshots panel on the project page`.

### Task 4: Check it in the browser

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: clean, all pass.
- [ ] **Step 2: Start this worktree on port 3002**, using a temporary `projects-verify-3002` entry in `Simulation/.claude/launch.json` with `DATABASE_PATH` and `UPLOADS_PATH` under `data/verify/`. The owner signs in; never type the passcode. Afterwards, restore `launch.json` exactly and delete `data/verify/` and the copied `.env.local`.
- [ ] **Step 3: Check these:**
  - Uploading a PNG with a caption shows it in the grid, and the link opens the full image.
  - A `.png`-named text file is refused with the message and nothing is added.
  - A file over 5 MB is refused before upload.
  - The GET URL fetched with `credentials: "omit"` (no session cookie) answers 401 and serves no image.
  - Deleting the screenshot removes it, and its file is gone from `data/verify/uploads`.
  - Deleting the project removes its upload folder.
  - Export of a project with a screenshot has no screenshot text.
  - At 375px wide, the project page doesn't scroll sideways.
