# Daily flow part 1: Tasks and timers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tasks can run for several days, show progress through steps or time, log every stretch of work by day, never lose or invent time through a forgotten timer, and be changed from the row.

**Architecture:** Pure rules live in `src/lib/span.ts` (multi-day) and `src/lib/timer.ts` (long timers, reminders), so server and client share them. `src/server/tasks/log.ts` owns the work log, `steps.ts` the steps, and `day.ts` everything about "a day" (plan, shown tasks, numbers). `tasks.timer_started_at` stays the marker of the running timer; stopping writes `work_log` rows. Claude's context keeps its own old query.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Radix, Drizzle on better-sqlite3, zod, Vitest (node environment, no component tests).

**Spec:** `docs/superpowers/specs/2026-12-24-daily-flow-design.md`, "Parts", part 1. Read the whole spec; parts 2 and 3 are out of scope here except for their tables and columns.

## Global Constraints

- Work on branch `daily-flow-tasks` from `main`, in its own git worktree. One PR to `main`. Never merge or force-push without the owner's OK.
- Never run `npm run build` in the owner's `command-center` folder, touch port 3000, or stop node processes you did not start.
- Never read or print `.env.local`, `data/.test-passcode` or the owner's database.
- The migration may only create tables and add columns. If the generated SQL contains `DROP TABLE` or `__new_`, stop and report.
- All days are Asia/Kuala_Lumpur calendar days (`YYYY-MM-DD`). Only Saturday and Sunday are non-working days.
- Claude receives nothing new: `buildContext` output must not change because of this part.
- Notification text never contains a task title.
- Every action calls `requireSession()` first; every route calls `hasSession()` first and answers 401. Input goes through zod.
- Services take a `Db` and are tested with `createDb(":memory:")`. Multi-step writes use one transaction.
- No new npm packages. LF line endings. Read `node_modules/next/dist/docs/` before writing Next code.
- Each task ends with `npx tsc --noEmit`, `npm run lint` and `npm test` clean. Commits end with `Co-Authored-By: Claude <model> <noreply@anthropic.com>`.

## Review Focus

1. **Two tabs stop the same timer.** The time is logged once. (Task 3)
2. **A stop time before the start, or in the future.** It is refused and the timer keeps running. (Task 3)
3. **A custom range that is only a weekend,** without the weekend option. The option is switched on, so the task does not vanish. (Task 2)
4. **"Extend by a day" on a task that is already days over.** It ends on the next working day after today, not on another past day. (Task 2)
5. **A multi-day email task with steps, or a multi-day task that began yesterday.** Claude's context is the same as before this part. (Task 5)

## Files

| File | Responsibility |
|---|---|
| `src/lib/dates.ts` | + `isRealDate`, `isWeekend`, `dayStartMs` |
| `src/lib/span.ts` (new) | Multi-day rules |
| `src/lib/timer.ts` (new) | Long-timer and reminder rules |
| `src/server/tasks/log.ts` (new) | Work log rows and totals |
| `src/server/tasks/steps.ts` (new) | Steps |
| `src/server/tasks/day.ts` (new) | A day's plan, shown tasks, numbers, history |
| `src/server/tasks/view.ts` (new) | `TaskView`: a task with its totals and steps |
| `src/server/tasks/{service,actions,schemas}.ts` | Timer, move, duration; actions |
| `src/components/tasks/*` | Row, progress, steps, stop question, quick changes, reminder |

---

### Task 1: Tables, columns and migration

**Agent:** senior-architect.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `drizzle/0006_*.sql` and its snapshot, with `npm run db:generate`
- Create: `src/server/db/migration-helpers.ts` (move `DIR`, `migrationTags`, `fullTag`, `runMigration`, `migrateTo`, `count` out of `projects-migration.test.ts`, which then imports them)
- Test: `src/server/db/daily-flow-migration.test.ts`

**Interfaces — Produces** (Drizzle names; SQL names are snake_case as in the spec's "Data"):
- `workLog`: `id`, `taskId` (tasks, set null), `projectId` (projects, set null), `projectName`, `title` not null, `day` not null, `minutes` not null, `startedAt`, `endedAt`, timestamps. Indexes `work_log_day_idx`, `work_log_task_idx`.
- `taskSteps`: `id`, `taskId` (tasks, cascade, not null), `text` not null, `doneAt`, `sortOrder` default 0, timestamps. Index `task_steps_task_idx`.
- `dayNotes`: `id`, `day` not null, `kind` (`learning` | `result`), `text` not null, `url`, `taskId` (tasks, set null), `projectName`, timestamps. Index `day_notes_day_idx`.
- `dayLogs`: `day` primary key, `plannedAt`, `wrappedAt`.
- `tasks`: + `endDate`, `includeWeekends` (boolean, default false), `movedCount` (default 0). `projects`: + `isPersonal` (boolean, default false). `projectEntries`: + `url`, `loggedOn`.
- Types `WorkLog`, `TaskStep`, `DayNote`, `DayLog`, exported like the existing ones.

- [ ] **Step 1: Write the failing test**

```ts
it("only creates tables and adds columns", () => {
  const sql = fs.readFileSync(path.join(DIR, `${fullTag("0006")}.sql`), "utf8");
  expect(sql).not.toMatch(/DROP TABLE|__new_|DELETE FROM/i);
});

it("keeps every existing row and value, including a running timer", () => {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  migrateTo(sqlite, "0005");
  sqlite.exec(`
    INSERT INTO projects (id, name, created_at, updated_at) VALUES ('p1', 'Indkom', 1, 1);
    INSERT INTO project_entries (id, project_id, kind, text, created_at, updated_at) VALUES ('e1', 'p1', 'learning', 'L', 1, 1);
    INSERT INTO tasks (id, title, actual_min, timer_started_at, scheduled_for, project_id, created_at, updated_at)
      VALUES ('t1', 'Run', 40, 123, '2026-12-07', 'p1', 1, 1);
  `);
  runMigration(sqlite, "0006");
  expect(sqlite.prepare("SELECT title, actual_min, timer_started_at, scheduled_for, project_id, end_date, include_weekends, moved_count FROM tasks").get())
    .toEqual({ title: "Run", actual_min: 40, timer_started_at: 123, scheduled_for: "2026-12-07", project_id: "p1", end_date: null, include_weekends: 0, moved_count: 0 });
  expect(count(sqlite, "project_entries")).toBe(1);
  expect(sqlite.prepare("SELECT is_personal FROM projects").get()).toEqual({ is_personal: 0 });
});
```

- [ ] **Step 2: Run it.** `npx vitest run src/server/db/daily-flow-migration.test.ts`. Expected: FAIL, "No migration 0006".
- [ ] **Step 3: Add the schema above, run `npm run db:generate`, and read the generated SQL** against the constraint.
- [ ] **Step 4: Run the full checks.** Expected: all pass, `projects-migration.test.ts` included.
- [ ] **Step 5: Commit** `Daily flow: tables and columns for the work log, steps and notes`.

---

### Task 2: Multi-day rules, moving and duration

**Agent:** senior-architect.

**Files:**
- Modify: `src/lib/dates.ts`, `src/lib/emailTasks.ts` (use `isRealDate`), `src/server/tasks/schemas.ts`, `src/server/tasks/service.ts`, `src/server/tasks/actions.ts`
- Create: `src/lib/span.ts`
- Test: `src/lib/span.test.ts`, `src/lib/dates.test.ts`, `src/server/tasks/tasks.test.ts`

**Interfaces — Produces:**
- `dates.ts`: `isRealDate(v: string): boolean`; `isWeekend(day: string): boolean`; `dayStartMs(day: string): number` (midnight in Kuala Lumpur).
- `span.ts`:
  - `type Span = { scheduledFor: string | null; endDate: string | null; includeWeekends: boolean }`
  - `countDays(from: string, to: string, weekends: boolean): number` (inclusive; 0 when `to < from`)
  - `endFor(start: string, days: number, weekends: boolean): string | null` (null when `days` is 1)
  - `spanState(s: Span, day: string): { kind: "none" } | { kind: "single" } | { kind: "off" } | { kind: "day"; n: number; of: number } | { kind: "over"; days: number }`. `none`: no start day. `single`: no end day. `off`: before the start, or a weekend the task skips.
  - `moveSpan(s: Span, newStart: string): { scheduledFor: string; endDate: string | null }`
  - `extendSpan(s: Span, days: number, today: string): string` (new end day, counted from the later of the current end and today)
  - `nextWorkday(day: string): string`; `nextMonday(day: string): string` (always after `day`)
- `service.ts`:
  - `updateTask(db, id, patch)`: `TaskPatch` gains `endDate` and `includeWeekends`. A patch with `scheduledFor` but no `endDate` moves the task and keeps its length. `scheduledFor: null` clears the end day too. An `endDate` equal to the start is stored as null. An `endDate` before the start, or without a start, throws. A range with no counted day sets `includeWeekends` to true. `movedCount` rises by 1 when an unfinished task's start moves to a later day.
  - `setDuration(db, id, days: number, includeWeekends: boolean, today: string): Task` (uses today when the task has no start day)
  - `extendTask(db, id, days: number, today: string): Task`
- `schemas.ts`: `dateInput` also requires `isRealDate`; `taskPatchInput` gains both fields; its `estimateMin` maximum becomes 6000.
- Actions `setDurationAction(taskId, days, includeWeekends)` (1 to 365 days) and `extendTaskAction(taskId, days)` (1 to 31). `refresh()` also revalidates `/projects/[id]` as a page.

- [ ] **Step 1: Write the failing tests** (2026-12-07 is a Monday)

```ts
it("counts working days", () => {
  expect(endFor("2026-12-07", 5, false)).toBe("2026-12-11");
  expect(endFor("2026-12-09", 5, false)).toBe("2026-12-15");
  expect(endFor("2026-12-07", 7, true)).toBe("2026-12-13");
  expect(endFor("2026-12-31", 3, false)).toBe("2027-01-04");
  expect(endFor("2026-12-07", 1, false)).toBeNull();
});
it("says which day of the span it is", () => {
  const s = { scheduledFor: "2026-12-09", endDate: "2026-12-15", includeWeekends: false };
  expect(spanState(s, "2026-12-08")).toEqual({ kind: "off" });
  expect(spanState(s, "2026-12-09")).toEqual({ kind: "day", n: 1, of: 5 });
  expect(spanState(s, "2026-12-12")).toEqual({ kind: "off" });
  expect(spanState(s, "2026-12-14")).toEqual({ kind: "day", n: 4, of: 5 });
  expect(spanState(s, "2026-12-17")).toEqual({ kind: "over", days: 2 });
  expect(spanState(s, "2026-12-19")).toEqual({ kind: "off" });
  expect(spanState({ ...s, includeWeekends: true }, "2026-12-12")).toEqual({ kind: "day", n: 4, of: 7 });
});
it("moves and extends", () => {
  const s = { scheduledFor: "2026-12-07", endDate: "2026-12-11", includeWeekends: false };
  expect(moveSpan(s, "2026-12-11")).toEqual({ scheduledFor: "2026-12-11", endDate: "2026-12-17" });
  expect(extendSpan(s, 1, "2026-12-09")).toBe("2026-12-14");
  expect(extendSpan(s, 1, "2026-12-16")).toBe("2026-12-17"); // already over
  expect(extendSpan({ ...s, endDate: null }, 1, "2026-12-07")).toBe("2026-12-08");
  expect(nextWorkday("2026-12-11")).toBe("2026-12-14");
  expect(nextMonday("2026-12-07")).toBe("2026-12-14");
});
```

In `tasks.test.ts`:

```ts
it("moving keeps the length and counts later moves of unfinished tasks", () => {
  const t = createTask(db, { title: "A", scheduledFor: "2026-12-07" });
  setDuration(db, t.id, 5, false, "2026-12-07");
  expect(updateTask(db, t.id, { scheduledFor: "2026-12-11" })).toMatchObject({ endDate: "2026-12-17", movedCount: 1 });
  expect(updateTask(db, t.id, { scheduledFor: "2026-12-10" }).movedCount).toBe(1); // earlier
  expect(updateTask(db, t.id, { scheduledFor: null })).toMatchObject({ scheduledFor: null, endDate: null });
});
it("a weekend-only range switches the weekend option on", () => {
  const t = createTask(db, { title: "A", scheduledFor: "2026-12-12" });
  expect(updateTask(db, t.id, { endDate: "2026-12-13" })).toMatchObject({ endDate: "2026-12-13", includeWeekends: true });
});
it("refuses an end day before the start, or without one", () => {
  const t = createTask(db, { title: "A", scheduledFor: "2026-12-09" });
  expect(() => updateTask(db, t.id, { endDate: "2026-12-08" })).toThrow();
  expect(() => updateTask(db, createTask(db, { title: "B" }).id, { endDate: "2026-12-08" })).toThrow();
});
it("rejects impossible dates", () => {
  expect(taskPatchInput.safeParse({ scheduledFor: "2026-02-31" }).success).toBe(false);
  expect(taskPatchInput.safeParse({ estimateMin: 6000 }).success).toBe(true);
});
```

- [ ] **Step 2: Run them.** `npx vitest run src/lib src/server/tasks`. Expected: FAIL, functions missing.
- [ ] **Step 3: Implement** the signatures above. Loop over days with `addDays`; spans are short, so no arithmetic shortcut is needed.
- [ ] **Step 4: Run the full checks.** Expected: pass, email-task tests included.
- [ ] **Step 5: Commit** `Tasks can run for several working days, and moving keeps their length`.

---

### Task 3: Work log, one timer, and long timers

**Agent:** senior-architect.

**Files:**
- Create: `src/lib/timer.ts`, `src/server/tasks/log.ts`
- Modify: `src/server/tasks/service.ts`, `src/server/tasks/actions.ts`, `src/server/tasks/schemas.ts`, `src/server/suggestions/apply.ts`, `src/components/chat/ApprovalCard.tsx`, `src/components/tasks/TaskRow.tsx` (only so it compiles)
- Test: `src/lib/timer.test.ts`, `src/server/tasks/log.test.ts`, `src/server/tasks/actions.test.ts`, `src/server/tasks/tasks.test.ts`, `src/server/suggestions/apply.test.ts`

**Interfaces — Consumes:** Task 1 tables; `dayStartMs`, `todayKL`.

**Interfaces — Produces:**
- `timer.ts`: `LONG_TIMER_MS = 3 * 60 * 60_000`; `needsStopAnswer(startedAt: number, nowMs: number): boolean` (more than 3 hours, or a different Kuala Lumpur day); `type StopChoice = { startedAt: number; at: number | null }` (an answer counts only for the timer with that start; `at: null` means do not log).
- `log.ts`:
  - `class TimerQuestion extends Error { taskId: string; title: string; startedAt: number }`
  - `splitByDay(startMs: number, endMs: number): { day: string; minutes: number; startedAt: number; endedAt: number }[]` (each part rounded to whole minutes; parts of 0 dropped)
  - `stopAndLog(db, task: Task, nowMs: number, stop?: StopChoice): number` (minutes logged; clears the timer; throws `TimerQuestion` when an answer is needed and `stop` is missing; throws when `at` is before the start or after `nowMs`)
  - `addLog(db, taskId, { day, minutes }): WorkLog`; `updateLog(db, id, { day?, minutes? }): WorkLog` (clears `startedAt` and `endedAt`, because they no longer match); `deleteLog(db, id): void`; `listLog(db, taskId): WorkLog[]` (newest day first)
  - `loggedByTask(db, range?: { from?: string; to?: string }): Map<string, number>` (one grouped query, inclusive days, rows without a task skipped)
- `service.ts`: `startTimer(db, id, nowMs, stop?)`, `stopTimer(db, id, nowMs, stop?)`, `setTaskStatus(db, id, status, nowMs, stop?)`, `deleteTask(db, id, nowMs, stop?)`. All still return what they return today.
  - `startTimer` throws "Task is finished" for a done task, and stops every other running timer in the same transaction. `stop` answers for those.
  - Setting `done` on a task that is already done changes nothing.
  - `deleteTask` logs a running timer first. The log rows stay, with `taskId` null.
  - `updateTask` copies a changed title or project to the task's log rows.
  - New time never goes into `actualMin`.
- Actions `startTimerAction`, `stopTimerAction`, `setTaskStatusAction`, `deleteTaskAction` take an optional `stop` and return `TimerResult = { ok: true; logged: number } | { ok: false; question: { taskId: string; title: string; startedAt: number } } | { ok: false; error: string }`. New: `addLogAction(taskId, { day, minutes })`, `updateLogAction(id, patch)`, `deleteLogAction(id)`, `listLogAction(taskId)`. Minutes 1 to 1440; `day` not after today.
- `acceptSuggestion` returns `{ status: "blocked"; error: "Stop this task's timer first, then accept." }` on `TimerQuestion`. The row stays `pending` and nothing is written.

- [ ] **Step 1: Write the failing tests** with `const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+08:00`)` and `const D = "2026-12-07"`

```ts
it("logs a stop on its day and leaves Earlier time alone", () => {
  const t = createTask(db, { title: "A" });
  startTimer(db, t.id, at(D, "09:00"));
  expect(stopTimer(db, t.id, at(D, "09:48"))).toMatchObject({ actualMin: 0, timerStartedAt: null });
  expect(listLog(db, t.id)).toMatchObject([{ day: D, minutes: 48, title: "A" }]);
});
it("logs once when two tabs stop the same timer", () => {
  const t = createTask(db, { title: "A" });
  startTimer(db, t.id, at(D, "09:00"));
  stopTimer(db, t.id, at(D, "09:30"));
  stopTimer(db, t.id, at(D, "09:40"));
  expect(listLog(db, t.id).map((l) => l.minutes)).toEqual([30]);
});
it("splits work across midnight", () => {
  const t = createTask(db, { title: "A" });
  startTimer(db, t.id, at(D, "23:30"));
  const end = at("2026-12-08", "00:45");
  stopTimer(db, t.id, end, { startedAt: at(D, "23:30"), at: end });
  expect(listLog(db, t.id).map((l) => [l.day, l.minutes])).toEqual([["2026-12-08", 45], [D, 30]]);
});
it("logs nothing under a minute", () => {
  const t = createTask(db, { title: "A" });
  startTimer(db, t.id, at(D, "09:00"));
  stopTimer(db, t.id, at(D, "09:00") + 20_000);
  expect(listLog(db, t.id)).toEqual([]);
});
it("starting a task stops the other one", () => {
  const a = createTask(db, { title: "A" });
  const b = createTask(db, { title: "B" });
  startTimer(db, a.id, at(D, "09:00"));
  startTimer(db, b.id, at(D, "09:20"));
  expect(listLog(db, a.id)).toMatchObject([{ minutes: 20 }]);
  expect(listTasks(db).filter((t) => t.timerStartedAt != null).map((t) => t.title)).toEqual(["B"]);
});
it("asks before saving a long or overnight timer, and changes nothing until answered", () => {
  const a = createTask(db, { title: "A" });
  const b = createTask(db, { title: "B" });
  startTimer(db, a.id, at(D, "09:00"));
  const late = at(D, "12:01");
  for (const go of [
    () => stopTimer(db, a.id, late),
    () => setTaskStatus(db, a.id, "done", late),
    () => startTimer(db, b.id, late),
    () => deleteTask(db, a.id, late),
  ]) expect(go).toThrow(TimerQuestion);
  expect(listLog(db, a.id)).toEqual([]);
  expect(listTasks(db).find((t) => t.id === a.id)).toMatchObject({ timerStartedAt: at(D, "09:00"), status: "in_progress" });
  startTimer(db, b.id, late, { startedAt: at(D, "09:00"), at: at(D, "10:00") });
  expect(listLog(db, a.id)).toMatchObject([{ minutes: 60 }]);
});
it("discards on request, and refuses a stop time before the start or in the future", () => {
  const t = createTask(db, { title: "A" });
  startTimer(db, t.id, at(D, "09:00"));
  expect(() => stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: at(D, "08:59") })).toThrow();
  expect(() => stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: at(D, "14:01") })).toThrow();
  expect(stopTimer(db, t.id, at(D, "14:00"), { startedAt: at(D, "09:00"), at: null }).timerStartedAt).toBeNull();
  expect(listLog(db, t.id)).toEqual([]);
});
it("keeps logged time when the task is deleted, under its last title", () => {
  const t = createTask(db, { title: "Old" });
  startTimer(db, t.id, at(D, "09:00"));
  updateTask(db, t.id, { title: "New" });
  deleteTask(db, t.id, at(D, "09:10"));
  expect(db.select().from(workLog).all()).toMatchObject([{ taskId: null, title: "New", minutes: 10 }]);
});
it("cannot start a finished task", () => {
  const t = createTask(db, { title: "A" });
  setTaskStatus(db, t.id, "done", at(D, "09:00"));
  expect(() => startTimer(db, t.id, at(D, "10:00"))).toThrow("Task is finished");
});
```

`timer.test.ts`: `needsStopAnswer` is false at exactly 3 hours, true one millisecond later, and true for 23:50 to 00:05.

`apply.test.ts`: a `task.update` card with `status: "done"` on a task whose timer has run 4 hours returns `{ status: "blocked" }`, the suggestion row is still `pending`, and the task is unchanged. After stopping it with `at: null`, accepting returns `accepted`.

`actions.test.ts`: copy the cookie and `next/navigation` mocks from `src/app/api/projects/screenshots.test.ts`. A table of every exported function of `@/server/tasks/actions`, taken from `Object.entries(await import(…))`, rejects with "REDIRECT" when signed out. Signed in, `stopTimerAction` on a 4-hour timer resolves to `{ ok: false, question: { taskId, title, startedAt } }`.

Update the existing timer tests: assert `listLog` minutes instead of `actualMin`. Do not weaken any other assertion.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** In `ApprovalCard`, read the JSON body on success and show `error` when `status` is `"blocked"`.
- [ ] **Step 4: Run the full checks.** Expected: pass.
- [ ] **Step 5: Commit** `Work log: time by day, one timer at a time, and a question for long timers`.

---

### Task 4: Steps and the task view

**Agent:** feature-builder.

**Files:**
- Create: `src/server/tasks/steps.ts`, `src/server/tasks/view.ts`, `src/lib/progress.ts`
- Modify: `src/server/tasks/actions.ts`, `src/server/tasks/schemas.ts`
- Test: `src/server/tasks/steps.test.ts`, `src/lib/progress.test.ts` (Task 3's signed-out table covers the new actions by itself)

**Interfaces — Consumes:** `loggedByTask` (Task 3), `taskSteps` (Task 1).

**Interfaces — Produces:**
- `steps.ts`: `addStep(db, taskId, text, doneAt: number | null = null): TaskStep` (added last; at most 100 per task, then throws); `renameStep(db, id, text)`; `setStepDone(db, id, done: boolean, nowMs)`; `moveStep(db, id, dir: "up" | "down")` (does nothing at the ends); `deleteStep(db, id)`.
- `view.ts`: `type TaskView = Task & { totalMin: number; todayMin: number; steps: TaskStep[] }`; `withDetails(db, tasks: Task[], today: string): TaskView[]`. `totalMin` is `actualMin` plus all log rows. It loads totals and steps with a fixed number of queries, and never builds an `inArray` from every task id.
- `progress.ts`: `progressOf(t: { estimateMin: number | null; totalMin: number; steps: { text: string; doneAt: number | null }[] }): { kind: "none" } | { kind: "steps"; done: number; open: number; next: string | null } | { kind: "time"; pct: number; overMin: number }`. Steps win over time. `pct` is 0 to 100.
- Actions `addStepAction(taskId, text, done: boolean)`, `renameStepAction`, `setStepDoneAction`, `moveStepAction`, `deleteStepAction`. Text is trimmed, 1 to 200 characters.

- [ ] **Step 1: Write the failing tests** (`D` as in Task 3)

```ts
it("prefers steps, then time, then nothing", () => {
  const steps = [{ text: "Map", doneAt: 1 }, { text: "Copy", doneAt: 2 }, { text: "Test load", doneAt: null }];
  expect(progressOf({ estimateMin: 60, totalMin: 30, steps })).toEqual({ kind: "steps", done: 2, open: 1, next: "Test load" });
  expect(progressOf({ estimateMin: 60, totalMin: 30, steps: [] })).toEqual({ kind: "time", pct: 50, overMin: 0 });
  expect(progressOf({ estimateMin: 60, totalMin: 90, steps: [] })).toEqual({ kind: "time", pct: 100, overMin: 30 });
  expect(progressOf({ estimateMin: null, totalMin: 90, steps: [] })).toEqual({ kind: "none" });
});
it("adding a step never lowers the finished count, and finishing all leaves the task open", () => {
  const t = createTask(db, { title: "A" });
  addStep(db, t.id, "one", 5);
  addStep(db, t.id, "two");
  expect(withDetails(db, listTasks(db), D)[0].steps.map((s) => [s.text, s.doneAt])).toEqual([["one", 5], ["two", null]]);
  setStepDone(db, withDetails(db, listTasks(db), D)[0].steps[1].id, true, 9);
  expect(listTasks(db)[0].status).toBe("todo");
});
it("adds Earlier time to logged time", () => {
  const t = createTask(db, { title: "A" });
  updateTask(db, t.id, { actualMin: 40 });
  addLog(db, t.id, { day: D, minutes: 20 });
  addLog(db, t.id, { day: "2026-12-04", minutes: 5 });
  expect(withDetails(db, listTasks(db), D)[0]).toMatchObject({ totalMin: 65, todayMin: 20 });
});
```

Also test `moveStep` in the middle and at both ends, and that a deleted task takes its steps with it.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full checks.** Expected: pass.
- [ ] **Step 5: Commit** `Steps on tasks, and one shared rule for progress`.

---

### Task 5: The day's plan and its numbers

**Agent:** senior-architect.

**Files:**
- Create: `src/server/tasks/day.ts`
- Modify: `src/server/tasks/service.ts` (remove `dailyStats` and `completionHistory`; adjust `listUnfinishedBefore`, `countOpenToday`, `listTasks`), `src/app/(dashboard)/page.tsx`, `src/components/today/{DayStrip,KpiTiles,HistoryPanel}.tsx`
- Test: `src/server/tasks/day.test.ts`, `src/server/tasks/tasks.test.ts`, `src/server/claude/context.test.ts`

**Interfaces — Consumes:** `spanState`, `countDays` (Task 2); `loggedByTask` (Task 3); `taskSteps`.

**Interfaces — Produces:**
- `day.ts`:
  - `dayPlan(db, day): Task[]`: one-day tasks with that start day, finished or not, plus multi-day tasks whose `spanState` is `day` or `over`, up to and including the day they were finished.
  - `shownToday(db, today): Task[]`: `dayPlan`, plus tasks finished today, running, or with time logged today. Ordered as `listTasksForDay` orders.
  - `dayStats(db, day, nowMs): { done: number; total: number; completionPct: number; estimateMin: number; actualMin: number }`. `done`: every task finished that day. `total`: size of the plan. `completionPct`: share of the plan complete for the day. The other two as in the spec's "Changes to existing numbers"; `actualMin` includes today's part of a running timer.
  - `dayHistory(db, endDay, days = 7): { date: string; done: number; total: number }[]`, oldest first.
- `service.ts`: `listUnfinishedBefore` returns one-day tasks only. `countOpenToday` skips multi-day tasks on a weekend they do not include. `listTasks`' range matches any overlap of start to end day.
- `listTasksForDay` stays exactly as it is, used only by `context.ts`, with a comment saying why: Claude must not receive more until the privacy fixes in part 3.

- [ ] **Step 1: Write the failing tests** (`at` and `D` as in Task 3; `week` is a task started on `D` with `setDuration(…, 5, false, D)`)

```ts
it("keeps a multi-day task in the plan until it is finished", () => {
  const titles = (day: string) => dayPlan(db, day).map((t) => t.title);
  expect(titles("2026-12-09")).toEqual(["week"]);
  expect(titles("2026-12-12")).toEqual([]); // Saturday
  expect(titles("2026-12-15")).toEqual(["week"]); // over
  setTaskStatus(db, week.id, "done", at("2026-12-09", "15:00"));
  expect(titles("2026-12-09")).toEqual(["week"]);
  expect(titles("2026-12-10")).toEqual([]);
});
it("counts a task on the day it was finished", () => {
  const t = createTask(db, { title: "backlog" });
  setTaskStatus(db, t.id, "done", at("2026-12-09", "00:30")); // still 8 Dec in UTC
  expect(dayStats(db, "2026-12-09", at("2026-12-09", "12:00"))).toMatchObject({ done: 1, total: 1, completionPct: 0 });
  expect(shownToday(db, "2026-12-09").map((x) => x.title).sort()).toEqual(["backlog", "week"]);
  expect(dayHistory(db, "2026-12-09").at(-1)).toEqual({ date: "2026-12-09", done: 1, total: 1 });
});
it("counts progress on a multi-day task for the day bar, but not on its last day", () => {
  addLog(db, week.id, { day: "2026-12-09", minutes: 10 });
  addLog(db, week.id, { day: "2026-12-11", minutes: 10 });
  expect(dayStats(db, "2026-12-09", at("2026-12-09", "18:00")).completionPct).toBe(100);
  expect(dayStats(db, "2026-12-11", at("2026-12-11", "18:00")).completionPct).toBe(0);
});
it("shares the remaining estimate over the days left, and does not shrink during the day", () => {
  updateTask(db, week.id, { estimateMin: 600 });
  addLog(db, week.id, { day: D, minutes: 120 });
  const est = () => dayStats(db, "2026-12-09", at("2026-12-09", "18:00")).estimateMin;
  expect(est()).toBe(160);
  addLog(db, week.id, { day: "2026-12-09", minutes: 60 });
  expect(est()).toBe(160);
});
it("counts only today's part of a running timer", () => {
  startTimer(db, week.id, at("2026-12-08", "23:30"));
  expect(dayStats(db, "2026-12-09", at("2026-12-09", "00:20")).actualMin).toBe(20);
});
```

In `context.test.ts`: build the context with one task planned today, then add a multi-day task started yesterday, a finished backlog task, steps and logged time on today's task, and a multi-day email task started today with a step. The context string is identical before and after.

Move the old `dailyStats` and `completionHistory` tests to the new functions and rule. Extend the `listTasks` range, `listUnfinishedBefore` and `countOpenToday` tests with a multi-day task each.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Compare `completedAt` with `dayStartMs` bounds; do not convert dates in SQL. On Today, tasks already in `shownToday` are left out of "Unfinished from earlier days".
- [ ] **Step 4: Update the panels.** `DayStrip` is complete when `completionPct` is 100. `HistoryPanel` scales bars to the busiest of its days, with the bubble and label saying "N done · M planned". `KpiTiles`' first tile keeps "N% of today's plan".
- [ ] **Step 5: Run the full checks.** Expected: pass.
- [ ] **Step 6: Commit** `Today follows the plan for the day and counts what was finished`.

---

### Task 6: The row: progress, steps, and stopping

**Agent:** feature-builder.

**Files:**
- Create: `src/components/tasks/TaskProgress.tsx`, `TaskSteps.tsx`, `AfterStop.tsx`, `StopQuestion.tsx`
- Modify: `src/components/tasks/TaskRow.tsx`, `TaskList.tsx` (takes `TaskView[]`), and the three pages that render `TaskList` (Today, Tasks, project), which wrap their tasks in `withDetails`

**Interfaces — Consumes:** `TaskView`, `progressOf`, `spanState`, `needsStopAnswer`, `StopChoice`, `TimerResult`, and the step and timer actions.

**Interfaces — Produces:** `StopQuestion({ title, startedAt, open, onOpenChange, onAnswer }: { title: string; startedAt: number; open: boolean; onOpenChange: (o: boolean) => void; onAnswer: (stop: StopChoice) => Promise<void> })`, used again by Task 8.

- [ ] **Step 1: `TaskProgress`.** Steps: one filled block per finished step, then one empty block per open step, and the text "2 done · next: Test load" ("2 done" when none is open). Above 12 steps, text only. Time: a bar with "1h30m of 3h", or "30m over 3h". No percentage is shown for steps. The visual has a text equivalent for screen readers.
- [ ] **Step 2: The row's meta line** shows "Day 3 of 5" or "2 days over" ("1 day over") from `spanState`, and "48m today" when `todayMin` is above 0.
- [ ] **Step 3: `TaskSteps`,** opened by a button with `aria-expanded` on the row: tick, rename, up and down buttons, delete, and an "Add step…" field that keeps focus after Enter. On a failure the typed text stays and a message with `role="alert"` appears.
- [ ] **Step 4: Stopping.** After a successful stop from the row, `AfterStop` appears under it, not as a dialog: "Logged 48m" ("Less than a minute, not logged" when 0), "What did you finish?" (tick open steps, or type one, saved as done), "What's next?" (saved as an open step), and Skip. It closes after Save or Skip.
- [ ] **Step 5: `StopQuestion`.** Title "When did you stop?", the task title and its start time. Choices: "Just now", a date-and-time field limited to between the start and now, and "Don't log this time". Closing it changes nothing. The row opens it when `needsStopAnswer` is true or when an action returns `question`, then repeats the same action with the answer. When starting a task returns a question about another task, it shows that other task's title.
- [ ] **Step 6: Delete with a running timer** stops it first through the same path, then starts the existing undo countdown.
- [ ] **Step 7: Results.** Every timer action's result is handled: `error` shows on the row with `role="alert"`.
- [ ] **Step 8: Run the full checks,** then **commit** `Task rows show progress and ask what you finished`.

---

### Task 7: Quick changes on the row

**Agent:** feature-builder.

**Files:**
- Create: `src/components/tasks/TimeLogDialog.tsx`, `src/components/tasks/DurationDialog.tsx`
- Create: `src/lib/changed.ts`; Test: `src/lib/changed.test.ts`
- Modify: `src/components/tasks/TaskRow.tsx`, `TaskEditDialog.tsx`, `src/components/growth/PlanItemForm.tsx`, `src/components/projects/ProjectForm.tsx`

**Interfaces — Produces:**
- `changed.ts`: `changedFields<T extends object>(before: T, after: Partial<T>): Partial<T>` (only keys whose value differs); `withCurrent(options: Option[], id: string | null): Option[]` (adds `{ id, title: "Current link (finished)" }` at the end when `id` is set and missing).

- [ ] **Step 1: Write the failing tests**

```ts
it("keeps only what changed", () => {
  expect(changedFields({ title: "A", notes: null, actualMin: 5 }, { title: "A", notes: "x", actualMin: 5 })).toEqual({ notes: "x" });
});
it("keeps a link to something no longer listed", () => {
  const o = [{ id: "g1", title: "Goal" }];
  expect(withCurrent(o, "g1")).toEqual(o);
  expect(withCurrent(o, null)).toEqual(o);
  expect(withCurrent(o, "g9")).toEqual([...o, { id: "g9", title: "Current link (finished)" }]);
});
```

- [ ] **Step 2: Run them (FAIL), implement, run again (PASS).**
- [ ] **Step 3: Estimate.** Clicking it (or "Add estimate" in the menu) turns it into a field that accepts what quick add accepts after `~` ("45m", "1h30m", "2h"), up to 100 hours. Enter or leaving the field saves, Escape cancels, empty clears. Move the time-text parsing out of `quickAdd.ts` into `parseMinutes(text: string): number | null` in `src/lib/format.ts` and use it in both places; quick add keeps its 24-hour limit and its tests pass unchanged. Add tests for "1h30m", "45m", "90m", "2h", "abc" and "0m" (the last two give null).
- [ ] **Step 4: Time** opens `TimeLogDialog`: one line per log row (day, minutes, delete), "Earlier time" as one editable line when `actualMin` is above 0, and "Add time" with a day (default today) and minutes. Each line saves on its own.
- [ ] **Step 5: Day.** In the row's menu, for unfinished tasks: Today (when not today), the next working day ("Tomorrow", or its weekday name when it is not tomorrow), Next Monday, "Pick a day…" and "No day". Leave out Next Monday when it is the same day as the choice above. All use `updateTaskAction` with only `scheduledFor`. The shown day or span is also a button that opens this menu.
- [ ] **Step 6: Duration.** `DurationDialog`: 1 day, 3 days, 1 week (5 days, or 7 with weekends), a custom end day, and "Include weekends". A started, unfinished task also gets "Extend by a day" and "Extend by a week" in the menu.
- [ ] **Step 7: `TaskEditDialog`.** Use `onSubmit` with `preventDefault`, so a failed save keeps the typed text. Send only `changedFields`. Add an End day field and the weekend checkbox. Use `withCurrent` for goals and Growth items here, and for the goal in `PlanItemForm` and `ProjectForm`. Label Actual as "Earlier time (min)" and show it only when it is above 0.
- [ ] **Step 8: Run the full checks,** then **commit** `Change a task's time, day and duration from its row`.

---

### Task 8: "Still working?" reminder

**Agent:** senior-architect.

**Files:**
- Modify: `src/lib/timer.ts`, `src/app/(dashboard)/layout.tsx`, `src/app/(dashboard)/page.tsx`
- Create: `src/app/api/timer/route.ts`, `src/components/tasks/TimerWatch.tsx`, `src/components/today/ReminderSettings.tsx`
- Test: `src/lib/timer.test.ts`, `src/app/api/timer/route.test.ts`

**Interfaces — Consumes:** `StopQuestion` (Task 6), `needsStopAnswer`, `stopTimerAction`, `loggedByTask`, `useStored`.

**Interfaces — Produces:**
- `GET /api/timer`: `{ running: Running | null }` with `type Running = { id: string; title: string; startedAt: number; estimateMin: number | null; totalMin: number }`. `totalMin` leaves out the running stretch. `Cache-Control: no-store`.
- `timer.ts`:
  - `type NudgeState = { key: string; answeredAt: number | null; notifiedAt: number | null }`, `key` being `` `${id}:${startedAt}` ``
  - `nudgeDueAt(r: Running, s: NudgeState | null): number`: with an answer for this key, one hour after it. Otherwise when the total reaches the estimate, or one hour after the start when there is no estimate or it was already reached. Never later than `LONG_TIMER_MS` after the start, so a week-long estimate cannot hide a forgotten timer.
  - `shouldNotify(r: Running, s: NudgeState | null, nowMs: number): boolean`: due, and not notified since it fell due, or last notified an hour or more ago.

- [ ] **Step 1: Write the failing tests** (`MIN = 60_000`, start at 0, `r = { id: "t", title: "T", startedAt: 0, estimateMin: 90, totalMin: 60 }`)

```ts
it("is due at the estimate, or after an hour", () => {
  expect(nudgeDueAt(r, null)).toBe(30 * MIN);
  expect(nudgeDueAt({ ...r, estimateMin: null }, null)).toBe(60 * MIN);
  expect(nudgeDueAt({ ...r, totalMin: 90 }, null)).toBe(60 * MIN);
  expect(nudgeDueAt({ ...r, estimateMin: 600, totalMin: 0 }, null)).toBe(180 * MIN);
  expect(nudgeDueAt(r, { key: "t:0", answeredAt: 40 * MIN, notifiedAt: 30 * MIN })).toBe(100 * MIN);
  expect(nudgeDueAt(r, { key: "other:0", answeredAt: 40 * MIN, notifiedAt: null })).toBe(30 * MIN);
});
it("notifies once, then hourly while unanswered", () => {
  const s = { key: "t:0", answeredAt: null, notifiedAt: 30 * MIN };
  expect(shouldNotify(r, null, 29 * MIN)).toBe(false);
  expect(shouldNotify(r, null, 30 * MIN)).toBe(true);
  expect(shouldNotify(r, s, 45 * MIN)).toBe(false);
  expect(shouldNotify(r, s, 90 * MIN)).toBe(true);
});
```

Route: 401 when signed out; `{ running: null }` with no timer; otherwise the task with `totalMin` made of Earlier time plus log rows.

- [ ] **Step 2: Run them (FAIL), implement the two functions and the route, run again (PASS).**
- [ ] **Step 3: `TimerWatch`** in the dashboard layout. It fetches every 30 seconds, when the tab becomes visible, and after a timer action. When due, it shows a banner, not a dialog: `Still working on “T”? 1h05m so far.` with "Keep going", "Stop now" and "I stopped earlier…" (opens `StopQuestion`). When `needsStopAnswer` is true, "Stop now" opens `StopQuestion` too. State is kept in `localStorage` as `cc-timer-nudge`, so all tabs agree and an answer in one closes the banner in the others.
- [ ] **Step 4: Windows notification.** Sent when `shouldNotify` is true, `cc-notify` is `"on"` and permission is granted. Title "Command Center", body "Still working on your task? The timer is running." Send it inside `navigator.locks.request("cc-nudge", { ifAvailable: true }, …)`, re-reading and writing `notifiedAt` in the lock, so only one tab sends it. Clicking it focuses the tab.
- [ ] **Step 5: `ReminderSettings`** on Today, beside the day strip: a switch for "Still working?" (`cc-remind-timer`, on by default, also hides the banner), and "Turn on Windows notifications", which asks for permission only on that click and explains when the browser has blocked it. Include the tip: "If reminders stop, add this site to your browser's list of sites that never sleep."
- [ ] **Step 6: Run the full checks,** then **commit** `Ask if you are still working when a timer runs long`.

---

### Task 9: Check in the browser and document

**Agent:** main session for the browser; fast-worker for the checks.

**Files:** Modify `README.md` (Tasks and Today bullets; delete the line promising Phase 4 Google).

- [ ] **Step 1: Set up a throwaway app in the worktree.** Run setup there with a random `CC_PASSCODE`, which writes the worktree's own `.env.local` and database. Do not copy the owner's `.env.local`. Start `next dev` on port 3002 through a temporary launch entry, and remove the entry afterwards.
- [ ] **Step 2: Walk through** each of these with throwaway tasks:
  - add a task, set 1 week, see "Day 1 of 5"; move it to Next Monday and see its length kept
  - start, stop, finish one step and add the next; add a step and see the finished blocks stay
  - start a second task and see the first one stop
  - set `timer_started_at` to yesterday in the throwaway database; stop, tick, start another and delete each ask first
  - correct a log line, add time by hand, and see Today's numbers follow
  - edit only a note on a task linked to a finished goal, and see the link kept
  - make the banner fall due, answer it in one tab and see it close in another
- [ ] **Step 3: Check** keyboard only, 375px width, reduced motion, no console errors, and accessible names in the page's accessibility tree.
- [ ] **Step 4: A real Windows notification** needs the owner's browser. Ask the owner to turn it on and confirm one arrives, and to leave the tab in the background for 20 minutes to see whether it sleeps.
- [ ] **Step 5: Run the full checks** and **commit** `README: multi-day tasks, steps and the work log`.
- [ ] **Step 6: Before going live,** remind the owner: back up `data/` including `uploads/`, stop port 3000, `git pull`, `npm run build`, start again.
