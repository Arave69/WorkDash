# Command Center Phase 1 (Foundation + Core Modules) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local-only Next.js app on `127.0.0.1:3000` with passcode login, an eye-safe dark shell, and working Tasks, Goals, Growth and Resume modules backed by one SQLite file.

**Architecture:** Each module has a pure service file (`src/server/<module>/service.ts`) whose functions take a Drizzle `db` as the first argument, so Vitest runs them against an in-memory SQLite. Thin server actions (`actions.ts`) validate input with zod, call the service, and `revalidatePath`. Pages are server components that read through the services.

**Tech Stack:** Next.js (App Router, latest stable), TypeScript, Tailwind CSS v4, shadcn/ui, better-sqlite3 + drizzle-orm + drizzle-kit, zod, ulid, @dnd-kit/sortable, Vitest, tsx.

**Spec:** `docs/superpowers/specs/2026-12-02-command-center-design.md` (read §5–§11 before starting).

## Global Constraints

- Server binds to `127.0.0.1` only: `next dev -H 127.0.0.1` / `next start -H 127.0.0.1`, port `3000` (overridable by `PORT`).
- No paid services, no CDNs at runtime, no network calls in Phase 1.
- IDs: ULID text. Timestamps: integer epoch ms (`created_at`, `updated_at` on every table). Dates: `YYYY-MM-DD` text.
- "Today" and all date logic use timezone `Asia/Kuala_Lumpur`.
- Theme tokens exactly as spec §9: `--bg #0F1117`, `--surface #161922`, `--surface-2 #1D2130`, `--border #2A2F3D`, `--text #E2E8F0`, `--text-muted #94A3B8`, `--accent #7C9CBF`, `--success #7FA88A`, `--warning #C9A96E`, `--danger #C47F7F`. No `#FFFFFF` text anywhere, no glow/neon.
- Secrets live only in `.env.local`; `data/` and `.env*.local` stay gitignored (already in `.gitignore`).
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Windows 11, Node 24, npm. Commands below are PowerShell.

## Review Focus

1. **Day boundary:** at 2026-12-02T16:30Z it is already 2026-12-03 in KL; "today" must be the KL date, not UTC. → test in Task 1.
2. **Quick-add oddities:** `"Fix ETL ~"`, `"~30m"` alone, `"Fix ~0m"`, `"Fix ~abc"` must never lose the title or store a 0/NaN estimate. → tests in Task 6.
3. **Running timer on done/delete:** marking a task done (or deleting it) while its timer runs must add elapsed minutes once and clear the timer. → tests in Task 6.
4. **Deleting a parent:** deleting a goal unlinks its tasks and plan items; deleting an experience moves its bullets to unassigned. Nothing else is deleted. → tests in Tasks 8 and 10.
5. **Bad sessions:** wrong passcode, tampered cookie, expired cookie, and foreign `Host`/`Origin` are all refused. → tests in Tasks 3 and 4.

---

### Task 1: Scaffold the app

**Files:**
- Create: Next.js scaffold at repo root (`package.json`, `next.config.ts`, `tsconfig.json`, `src/app/*`, `postcss.config.mjs`, `eslint.config.mjs`)
- Create: `vitest.config.ts`, `src/lib/dates.ts`, `src/lib/dates.test.ts`
- Modify: `.gitignore` (merge scaffold entries, keep existing lines)

**Interfaces:**
- Produces: `todayKL(now?: Date): string` → `YYYY-MM-DD` in Asia/Kuala_Lumpur; `addDays(date: string, n: number): string`.

- [ ] **Step 1: Scaffold in a temp folder and copy in** (repo root is not empty)

```powershell
npx create-next-app@latest ..\cc-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes
```
Copy everything except `.git` and `README.md` from `..\cc-scaffold` into the repo root; merge its `.gitignore` lines into ours; delete `..\cc-scaffold`.

- [ ] **Step 2: Install deps**

```powershell
npm i better-sqlite3 drizzle-orm zod ulid @dnd-kit/core @dnd-kit/sortable
npm i -D drizzle-kit vitest tsx @types/better-sqlite3
```

- [ ] **Step 3: Set scripts and config.** `package.json` scripts: `dev: next dev -H 127.0.0.1`, `start: next start -H 127.0.0.1`, `build: next build`, `test: vitest run`, `db:generate: drizzle-kit generate`, `setup: tsx scripts/setup.ts`. `next.config.ts`: `serverExternalPackages: ["better-sqlite3"]`. `vitest.config.ts`: node environment, `@` alias to `src`.

- [ ] **Step 4: Write failing test `src/lib/dates.test.ts`**

```ts
expect(todayKL(new Date("2026-12-02T16:30:00Z"))).toBe("2026-12-03");
expect(todayKL(new Date("2026-12-02T15:59:00Z"))).toBe("2026-12-02");
expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
```

- [ ] **Step 5: Run** `npx vitest run src/lib/dates.test.ts` → FAIL (module missing).
- [ ] **Step 6: Implement `src/lib/dates.ts`** with `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" })`; `addDays` works on UTC noon to avoid DST/offset drift.
- [ ] **Step 7: Run** tests → PASS. Run `npm run build` → succeeds.
- [ ] **Step 8: Commit** `chore: scaffold next.js app with vitest`.

---

### Task 2: Database schema and client

**Files:**
- Create: `drizzle.config.ts`, `src/server/db/schema.ts`, `src/server/db/client.ts`, `src/server/db/client.test.ts`, `drizzle/` (generated)

**Interfaces:**
- Produces: `createDb(path: string): Db` (opens SQLite, enables `PRAGMA foreign_keys = ON` and `journal_mode = WAL` for files, runs migrations from `drizzle/`); `getDb(): Db` (singleton on `process.env.DATABASE_PATH ?? "data/command-center.db"`, creates `data/` if missing); `type Db`; table exports `tasks, goals, planItems, resumeProfile, experiences, education, resumeBullets`; row types `Task, Goal, PlanItem, Experience, Education, ResumeBullet, ResumeProfile` via `$inferSelect`.
- Shared helper `newId(): string` (ulid) and `timestamps` column spread in `schema.ts`.

- [ ] **Step 1: Write `schema.ts`** with exactly the Phase 1 tables and columns from spec §7: `tasks`, `goals`, `plan_items`, `resume_profile`, `experiences`, `education`, `resume_bullets`. Enums as text with Drizzle `enum` option. FKs: `tasks.goal_id → goals.id ON DELETE SET NULL`, `tasks.plan_item_id → plan_items.id ON DELETE SET NULL`, `plan_items.goal_id → goals.id ON DELETE SET NULL`, `resume_bullets.experience_id → experiences.id ON DELETE SET NULL`, `resume_bullets.plan_item_id → plan_items.id ON DELETE SET NULL`. `resume_bullets.lab_id` is plain nullable text in Phase 1 (FK added with `labs` in Phase 3). Index `tasks(scheduled_for)`.
- [ ] **Step 2: Generate migration** `npm run db:generate` → one SQL file in `drizzle/`.
- [ ] **Step 3: Write failing test `client.test.ts`**

```ts
const db = createDb(":memory:");
// insert goal g1, task t1 with goal_id g1; delete g1
expect(db.select().from(tasks).get()!.goalId).toBeNull();
expect(db.select().from(tasks).all()).toHaveLength(1);
```
- [ ] **Step 4: Run** → FAIL. **Step 5: Implement `client.ts`.** **Step 6: Run** → PASS.
- [ ] **Step 7: Commit** `feat(db): add phase 1 schema and sqlite client`.

---

### Task 3: Passcode, session tokens, setup script

**Files:**
- Create: `src/server/auth/passcode.ts`, `src/server/auth/session.ts`, `src/server/auth/auth.test.ts`, `scripts/setup.ts`, `.env.example`

**Interfaces:**
- Produces:
  - `hashPasscode(pass: string): Promise<string>` → `scrypt$<saltB64>$<hashB64>` (node `crypto.scrypt`, 16-byte salt, 64-byte key).
  - `verifyPasscode(pass: string, stored: string): Promise<boolean>` (timing-safe compare).
  - `signSession(secret: string, nowMs: number, ttlMs = 30 * 24 * 3600 * 1000): Promise<string>` → `<expMs>.<hmacB64url>`; **Web Crypto only** (`crypto.subtle` HMAC-SHA-256) so middleware can use it.
  - `verifySession(token: string | undefined, secret: string, nowMs: number): Promise<boolean>`.
  - Cookie name constant `SESSION_COOKIE = "cc_session"`.

- [ ] **Step 1: Write failing tests**

```ts
const h = await hashPasscode("correct horse");
expect(await verifyPasscode("correct horse", h)).toBe(true);
expect(await verifyPasscode("wrong", h)).toBe(false);
const t = await signSession("s".repeat(32), 1_000);
expect(await verifySession(t, "s".repeat(32), 2_000)).toBe(true);
expect(await verifySession(t, "x".repeat(32), 2_000)).toBe(false);          // wrong secret
expect(await verifySession(t.replace(/^\d+/, "9999999999999"), "s".repeat(32), 2_000)).toBe(false); // tampered exp
expect(await verifySession(t, "s".repeat(32), 1_000 + 31 * 24 * 3600 * 1000)).toBe(false);          // expired
expect(await verifySession(undefined, "s".repeat(32), 2_000)).toBe(false);
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Write `scripts/setup.ts`:** asks for a passcode twice (min 8 chars) via `node:readline/promises`; writes `.env.local` with `PASSCODE_HASH`, `SESSION_SECRET` (32 random bytes, base64url), `DATABASE_PATH=data/command-center.db`. If `.env.local` exists, only replaces `PASSCODE_HASH` and keeps other lines. Then calls `createDb(DATABASE_PATH)` to run migrations. `.env.example` lists the three keys with empty values.
- [ ] **Step 6: Verify** `npm run setup` creates `.env.local` and `data/command-center.db`; `git status` shows neither.
- [ ] **Step 7: Commit** `feat(auth): passcode hashing, session tokens, setup script`.

---

### Task 4: Request guard, middleware, login

**Files:**
- Create: `src/server/auth/guard.ts`, `src/server/auth/guard.test.ts`, `src/middleware.ts` (if the installed Next major is ≥ 16 and it names this file `proxy.ts`, use that name; check `node_modules/next/package.json`), `src/app/login/page.tsx`, `src/app/login/actions.ts`

**Interfaces:**
- Consumes: `verifySession`, `signSession`, `verifyPasscode`, `SESSION_COOKIE` (Task 3).
- Produces: `checkRequest(input: { method: string; host: string | null; origin: string | null; pathname: string; port: string }): "ok" | "forbidden"` — allowed hosts `localhost:<port>` and `127.0.0.1:<port>`; for non-GET/HEAD requests, `origin` must be `http://localhost:<port>` or `http://127.0.0.1:<port>`.

- [ ] **Step 1: Write failing tests**

```ts
const base = { method: "GET", host: "localhost:3000", origin: null, pathname: "/", port: "3000" };
expect(checkRequest(base)).toBe("ok");
expect(checkRequest({ ...base, host: "127.0.0.1:3000" })).toBe("ok");
expect(checkRequest({ ...base, host: "evil.com" })).toBe("forbidden");             // DNS rebinding
expect(checkRequest({ ...base, method: "POST", origin: "https://evil.com" })).toBe("forbidden");
expect(checkRequest({ ...base, method: "POST", origin: null })).toBe("forbidden");
expect(checkRequest({ ...base, method: "POST", origin: "http://localhost:3000" })).toBe("ok");
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement `guard.ts`.** **Step 4: Run** → PASS.
- [ ] **Step 5: Middleware:** `checkRequest` → 403 on forbidden. Then, except for `/login` and static assets (`_next/static`, `_next/image`, `favicon.ico`), redirect to `/login` when `verifySession(cookie)` is false.
- [ ] **Step 6: Login page + action:** single password field, `verifyPasscode` against `process.env.PASSCODE_HASH`; on success set `cc_session` cookie (`httpOnly`, `sameSite: "strict"`, `path: "/"`, `secure: false` since http localhost, `maxAge` 30 days) and redirect `/`; on failure wait 1 s and show "Wrong passcode". A "Lock" button in the header (Task 5) clears the cookie.
- [ ] **Step 7: Verify manually:** `npm run dev`, open `http://localhost:3000` → redirected to `/login`; wrong passcode shows the error; right one lands on `/`. `curl.exe -H "Host: evil.com" http://127.0.0.1:3000/` → 403.
- [ ] **Step 8: Commit** `feat(auth): localhost guard, middleware and passcode login`.

---

### Task 5: Theme tokens and dashboard shell

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Create: `src/app/(dashboard)/layout.tsx`, `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, shadcn components via CLI into `src/components/ui/`
- Delete: scaffold `src/app/page.tsx` (replaced by Task 7)

**Interfaces:**
- Produces: Tailwind color utilities `bg-bg`, `bg-surface`, `bg-surface-2`, `border-border`, `text-text`, `text-text-muted`, `text-accent`, `text-success`, `text-warning`, `text-danger` (via `@theme` mapping the CSS variables). Dashboard layout renders `{children}` in the main area; later phases mount the chat slide-over in a reserved right-hand slot.

- [ ] **Step 1:** `npx shadcn@latest init` (base color slate, CSS variables on), then add `button input textarea select dialog tabs badge progress card checkbox label dropdown-menu`. Map shadcn's variables (`--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--destructive`, `--ring`, …) onto the spec tokens so shadcn components use them.
- [ ] **Step 2:** In `globals.css` define the tokens in `:root` (dark only, `color-scheme: dark`), body uses `--bg`/`--text`. Group tokens under a comment block "THEME — edit here to restyle".
- [ ] **Step 3:** Sidebar links: Today `/`, Tasks `/tasks`, Goals `/goals`, Growth `/growth`, Resume `/resume`. Active link uses `--accent`. Header shows today's KL date (`todayKL`) and the Lock button. Below 768 px the sidebar collapses to a top menu.
- [ ] **Step 4: Verify:** `npm run build` succeeds; in the browser no text computes to `rgb(255, 255, 255)` (check with devtools on the shell).
- [ ] **Step 5: Commit** `feat(ui): eye-safe theme tokens and dashboard shell`.

---

### Task 6: Tasks service

**Files:**
- Create: `src/server/tasks/service.ts`, `src/server/tasks/quickAdd.ts`, `src/server/tasks/tasks.test.ts`

**Interfaces:**
- Consumes: `Db`, `tasks`, `Task`, `newId` (Task 2); `todayKL`, `addDays` (Task 1).
- Produces:
  - `parseQuickAdd(input: string): { title: string; estimateMin: number | null }` — trailing token `~<n>m`, `~<n>h`, `~<n.n>h`, `~<n>h<n>m`; estimate must be 1–1440 min, otherwise `null` and the token stays in the title. Empty title → throws.
  - `createTask(db, input: { title: string; scheduledFor?: string | null; estimateMin?: number | null; priority?: 1|2|3; goalId?: string | null; planItemId?: string | null; notes?: string; dueDate?: string | null; source?: "manual" }): Task` (default priority 2, source manual).
  - `updateTask(db, id: string, patch: Partial<Pick<Task, "title"|"notes"|"priority"|"scheduledFor"|"dueDate"|"estimateMin"|"actualMin"|"goalId"|"planItemId">>): Task`
  - `setTaskStatus(db, id, status: "todo"|"in_progress"|"done", nowMs: number): Task` — `done` sets `completedAt`, stops a running timer; leaving `done` clears `completedAt`.
  - `startTimer(db, id, nowMs): Task` (no-op if running; sets status `in_progress` if `todo`), `stopTimer(db, id, nowMs): Task` — adds `round((now - started)/60000)` to `actualMin`, clears `timerStartedAt`.
  - `deleteTask(db, id, nowMs): void`
  - `listTasksForDay(db, date: string): Task[]` — ordered by status (in_progress, todo, done), priority, created.
  - `listTasks(db, filter: { status?: Task["status"]; goalId?: string }): Task[]`
  - `dailyStats(db, date): { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number }`
  - `completionHistory(db, endDate: string, days = 7): { date: string; done: number; total: number }[]`

- [ ] **Step 1: Write failing tests** (one `it` each):

```ts
expect(parseQuickAdd("Fix ETL job ~30m")).toEqual({ title: "Fix ETL job", estimateMin: 30 });
expect(parseQuickAdd("Review PR ~1.5h")).toEqual({ title: "Review PR", estimateMin: 90 });
expect(parseQuickAdd("Design ~1h30m")).toEqual({ title: "Design", estimateMin: 90 });
expect(parseQuickAdd("Fix ETL ~")).toEqual({ title: "Fix ETL ~", estimateMin: null });
expect(parseQuickAdd("Fix ~0m")).toEqual({ title: "Fix ~0m", estimateMin: null });
expect(parseQuickAdd("Fix ~abc")).toEqual({ title: "Fix ~abc", estimateMin: null });
expect(() => parseQuickAdd("~30m")).toThrow();
expect(() => parseQuickAdd("   ")).toThrow();
// timer: start at 0, set done at 25 min → actualMin 25, timerStartedAt null, completedAt set
// timer: start at 0, deleteTask at 10 min → row gone, no throw
// stopTimer twice → minutes added once
// dailyStats with 3 tasks (1 done, est 30+60+null, actual 20) → { done:1, total:3, completionPct:33, estimateMin:90, actualMin:20 }
// completionHistory returns 7 entries, oldest first, zero-filled days included
```
- [ ] **Step 2: Run** `npx vitest run src/server/tasks` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(tasks): task service with quick-add, timer and stats`.

---

### Task 7: Today page and Tasks page

**Files:**
- Create: `src/server/tasks/actions.ts`, `src/app/(dashboard)/page.tsx`, `src/app/(dashboard)/tasks/page.tsx`, `src/components/tasks/QuickAdd.tsx`, `src/components/tasks/TaskList.tsx`, `src/components/tasks/TaskRow.tsx`, `src/components/tasks/TaskEditDialog.tsx`, `src/components/tasks/EfficiencyCard.tsx`

**Interfaces:**
- Consumes: Task 6 service; `getDb()`; `todayKL`.
- Produces: server actions `quickAddAction(text: string)`, `updateTaskAction(id, patch)`, `setTaskStatusAction(id, status)`, `startTimerAction(id)`, `stopTimerAction(id)`, `deleteTaskAction(id)`; each validates with zod and calls `revalidatePath("/")` and `revalidatePath("/tasks")`. `GoalSnapshot` slot on Today is filled in Task 8.

- [ ] **Step 1:** Today (`/`): left column QuickAdd (adds with `scheduledFor = todayKL()`) + today's TaskList; right column EfficiencyCard (done/total, %, estimate vs actual, 7-day CSS bars from `completionHistory`) and a placeholder for GoalSnapshot. Running timer shows elapsed `mm:ss` client-side.
- [ ] **Step 2:** `/tasks`: all tasks with status filter tabs, "schedule for today" button per row, edit dialog (all fields incl. goal/plan item selects, which stay empty until Tasks 8–9 exist).
- [ ] **Step 3: Verify in browser:** add `Fix ETL job ~30m` → row shows 30m est; start timer, wait ~1 min, mark done → actual ≥ 1m, efficiency shows 1/1 100%; restart `npm run dev` → data still there.
- [ ] **Step 4: Commit** `feat(tasks): today dashboard and tasks page`.

---

### Task 8: Goals

**Files:**
- Create: `src/server/goals/service.ts`, `src/server/goals/goals.test.ts`, `src/server/goals/actions.ts`, `src/app/(dashboard)/goals/page.tsx`, `src/components/goals/GoalCard.tsx`, `src/components/goals/GoalForm.tsx`, `src/components/goals/GoalSnapshot.tsx`
- Modify: `src/app/(dashboard)/page.tsx` (mount GoalSnapshot), `src/components/tasks/TaskEditDialog.tsx` (goal select)

**Interfaces:**
- Produces: `createGoal(db, input: { title; description?; horizon: "short"|"long"; targetDate?: string|null }): Goal`, `updateGoal(db, id, patch)`, `deleteGoal(db, id)`, `listGoals(db, filter?: { status?; horizon? }): GoalWithProgress[]` where `GoalWithProgress = Goal & { progress: number; taskCount: number; doneCount: number }`, `goalProgress(manual: number | null, linked: { status: Task["status"] }[]): number`, `linkTaskToGoal(db, taskId, goalId: string | null)`.

- [ ] **Step 1: Write failing tests**

```ts
expect(goalProgress(null, [])).toBe(0);
expect(goalProgress(null, [{status:"done"},{status:"todo"},{status:"done"}])).toBe(67);
expect(goalProgress(40, [{status:"done"}])).toBe(40);        // manual wins
// deleteGoal: linked task survives with goalId null; linked plan item survives with goalId null
```
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement service + actions.** **Step 4: Run** → PASS.
- [ ] **Step 5: UI:** `/goals` with Short-term / Long-term tabs, card = title, target date (warning colour when ≤ 14 days, danger when past), progress bar, linked tasks list, "add task to this goal" quick-add. Manual progress slider with "auto" reset. Today's GoalSnapshot shows top 3 active goals by nearest target date.
- [ ] **Step 6: Verify in browser:** create goal, link two tasks, finish one → 50%.
- [ ] **Step 7: Commit** `feat(goals): goals with linked tasks and progress`.

---

### Task 9: Growth (Future Planning)

**Files:**
- Create: `src/server/growth/service.ts`, `src/server/growth/growth.test.ts`, `src/server/growth/actions.ts`, `src/app/(dashboard)/growth/page.tsx`, `src/components/growth/PlanItemCard.tsx`, `src/components/growth/PlanItemForm.tsx`
- Modify: `TaskEditDialog.tsx` (plan item select)

**Interfaces:**
- Produces: `createPlanItem(db, input: { kind: "skill"|"certification"|"project"|"achievement"; title; description?; targetDate?; url?; goalId? }): PlanItem`, `updatePlanItem(db, id, patch, nowMs)` — status `done` sets `completedAt`, leaving `done` clears it; `deletePlanItem(db, id)`; `listPlanItems(db, kind?: PlanItem["kind"]): PlanItem[]`.

- [ ] **Step 1: Write failing tests:** status → done sets `completedAt = nowMs`; back to `in_progress` clears it; `url` that isn't `http(s)://` is rejected by the zod schema in `actions.ts` (test the exported schema `planItemInput`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: UI:** four tabs (Skills, Certifications, Projects, Achievements), cards with status badge, target date, link, linked goal. A disabled "Draft resume bullet" button on done items labelled "Phase 2".
- [ ] **Step 6: Commit** `feat(growth): skills, certifications, projects and achievements`.

---

### Task 10: Resume

**Files:**
- Create: `src/server/resume/service.ts`, `src/server/resume/resume.test.ts`, `src/server/resume/actions.ts`, `src/app/(dashboard)/resume/page.tsx`, `src/components/resume/ProfileForm.tsx`, `src/components/resume/ExperienceSection.tsx`, `src/components/resume/EducationSection.tsx`, `src/components/resume/BulletList.tsx`

**Interfaces:**
- Produces: `getProfile(db): ResumeProfile | null`, `upsertProfile(db, input)`; CRUD `createExperience/updateExperience/deleteExperience/listExperiences`, same for education; `createBullet(db, { text; experienceId?: string|null; planItemId?: string|null }): ResumeBullet` (appended: `sortOrder = max+1` within its experience), `updateBullet`, `deleteBullet`, `reorderBullets(db, experienceId: string | null, orderedIds: string[]): void`, `resumeAsText(db): string`.
- `listExperiences` orders by `endDate` null first (current role), then `startDate` desc.

- [ ] **Step 1: Write failing tests**

```ts
// deleteExperience → its bullets remain with experienceId null
// reorderBullets(db, e1, [b3, b1, b2]) → sortOrder 0,1,2 in that order; ids from another experience → throws
// resumeAsText with profile, 1 current role, 2 bullets, 1 done certification plan item →
expect(text).toBe(
`Ariff Example
Data Engineer

EXPERIENCE
Data Engineer — Acme Sdn Bhd (Jan 2024 – Present)
• Cut ETL runtime 40% by partitioning staging tables
• Built a machine-health dashboard used by 3 plants

CERTIFICATIONS
• AWS Certified Data Engineer – Associate`);
```
(Month format `MMM YYYY`; sections with no rows are omitted; skills section lists done `skill` plan items comma-separated under `SKILLS`; education under `EDUCATION`.)
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: UI:** `/resume` with profile form, experiences (each with its sortable bullet list via dnd-kit, keyboard-sortable too), "Unassigned drafts" list, education, read-only certifications/skills pulled from Growth, "Copy as text" button (whole resume) using `resumeAsText`. A disabled "Import resume (PDF/DOCX)" button labelled "Phase 2".
- [ ] **Step 6: Verify in browser:** enter one real role with 3 bullets, drag to reorder, reload → order kept; Copy as text pastes the expected layout.
- [ ] **Step 7: Commit** `feat(resume): manual resume editor with text export`.

---

### Task 11: Backup script, README, phase verification

**Files:**
- Create: `scripts/backup.ps1`, `README.md`

- [ ] **Step 1: `scripts/backup.ps1`:** param `-Destination` (required); uses `sqlite3`-free approach: run `node -e` with better-sqlite3 `db.backup(dest)` so a live WAL DB copies safely; output file `command-center-YYYY-MM-DD_HHmm.db`.
- [ ] **Step 2: README:** prerequisites, `npm install`, `npm run setup`, `npm run build; npm start` for daily use, `npm run dev` for development, backup command, "what is never committed".
- [ ] **Step 3: Full check:** `npm test` all green; `npm run build` succeeds; in the browser walk login → quick-add → timer → goal link → plan item done → resume copy; restart server and confirm data persists; `curl.exe -H "Host: evil.com" http://127.0.0.1:3000/` → 403.
- [ ] **Step 4: Commit and push**

```powershell
git add -A; git commit -m "docs: readme and backup script"; git push
```
