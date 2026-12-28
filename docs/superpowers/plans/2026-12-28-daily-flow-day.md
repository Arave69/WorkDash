# Daily flow part 2: Morning and evening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The day starts with a short plan and ends with a wrap-up that is mostly filled in, learnings and results are kept and searchable, and the owner gets advice worked out on the laptop.

**Architecture:** `src/server/day/` owns notes, day marks, the Log's read model and advice facts. Pure rules live in `src/lib/advice.ts` and `src/lib/remind.ts`, so they are tested without a database or a browser. The wrap-up is the Log page for one day. A note lives in one table at a time: `project_entries` with a project, `day_notes` without one, and keeps its id when it moves.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Radix, Drizzle on better-sqlite3, zod, Vitest (node environment, no component tests).

**Spec:** `docs/superpowers/specs/2026-12-24-daily-flow-design.md`, "Parts", part 2. Read the whole spec. "Advice from Claude" is part 3 and out of scope.

## Global Constraints

- Work on branch `daily-flow-day` from `main`, in its own git worktree. One PR to `main`. Never push, merge or force-push without the owner's OK.
- Never run `npm run build` in the owner's `command-center` folder, touch port 3000, or stop node processes you did not start.
- Never read or print `.env.local`, `data/.test-passcode` or the owner's database.
- No migration. Every table and column is already in `0006`. If a task seems to need one, stop and report.
- Claude receives nothing new: `buildContext` output must not change because of this part. The one exception is a note the owner saves on a visible project, which follows the existing project rules.
- Notification text never contains a task title.
- Every action calls `requireSession()` first; every route calls `hasSession()` first and answers 401. Input goes through zod. Links are http or https only.
- Services take a `Db` and are tested with `createDb(":memory:")`. Multi-step writes use one transaction.
- All days are Asia/Kuala_Lumpur calendar days (`YYYY-MM-DD`). Only Saturday and Sunday are non-working days.
- Every prompt can be skipped. No scores and no streaks. A failed save keeps the typed text and shows a message with `role="alert"`.
- No new npm packages. LF line endings. Read `node_modules/next/dist/docs/` before writing Next code.
- The repository is public. Write nothing about the owner's personal aims in code, docs, commits or the PR.
- Each task ends with `npx tsc --noEmit`, `npm run lint` and `npm test` clean. Commits end with `Co-Authored-By: Claude <model> <noreply@anthropic.com>`.

## Review Focus

1. **A page left open past midnight.** "Start my day" and "Finish wrap-up" mark the day that was on screen, not the new one. (Task 2)
2. **A note edited in a tab where it has since gained a project.** The edit reaches the same note, and there is still one copy. (Task 1)
3. **A timer still running at wrap-up time.** The wrap-up says so, because that time is not in the list yet. (Task 7)
4. **Time on a task that was deleted.** It is still listed and can be corrected in the wrap-up. (Tasks 2 and 7)
5. **Skipping Friday's wrap-up, then being asked again on Monday.** "Not now" silences that day for good, even after another day is skipped. (Task 9)

## Calls made in this plan (owner to check)

- While the day has no plan, the plan panel takes the place of the "Today's tasks" tile, so no task is listed twice.
- "Due within 3 days" also lists overdue tasks that have no day.
- Advice shows only on the day the wrap-up was finished, because it describes the current state.
- The estimate rule counts only finished tasks with logged time. A task without time would look instant.
- "A task keeps moving" skips tasks that were put back in the backlog.
- "No personal project time" appears only when no personal project got time, and ignores projects created in the last 5 working days.
- `/log` opens on this week.

## Files

| File | Responsibility |
|---|---|
| `src/server/day/notes.ts` (new) | Learnings and results, in either table |
| `src/server/day/marks.ts` (new) | Planned and wrapped marks, last open day |
| `src/server/day/log.ts` (new) | What a day or a range contains, and search |
| `src/server/day/advice.ts` (new) | Facts for the advice, read from the database |
| `src/server/day/{schemas,actions}.ts` (new) | Input rules and actions |
| `src/lib/advice.ts` (new) | Advice rules |
| `src/lib/remind.ts` (new) | When to prompt for the plan and the wrap-up |
| `src/server/tasks/day.ts` | + `listDueSoon`, `openForWrap` |
| `src/components/tasks/useTaskActions.ts` (new) | Timer and delete logic, moved out of `TaskRow` |
| `src/components/tasks/TaskChoices.tsx` (new) | Day or extend buttons under a row |
| `src/components/day/*` (new) | Plan panel, notes, wrap-up, log views, prompt banner |
| `src/app/(dashboard)/log/page.tsx`, `log/[day]/page.tsx` (new) | Week, month, search; one day |

---

### Task 1: Notes, personal projects, and deleting a project

**Agent:** senior-architect.

**Files:**
- Create: `src/server/day/notes.ts`, `src/server/day/schemas.ts`, `src/server/day/actions.ts`
- Modify: `src/server/projects/{service,schemas,actions}.ts`
- Test: `src/server/day/notes.test.ts`, `src/server/day/actions.test.ts`, `src/server/projects/projects.test.ts`, `src/server/claude/context.test.ts`, `src/server/projects/share.test.ts`

**Interfaces — Produces:**
- `notes.ts`:
  - `type Note = { id: string; day: string; kind: "learning" | "result"; text: string; url: string | null; projectId: string | null; projectName: string | null; createdAt: number }`. `projectName` is the project's current name, or the kept name of a deleted one.
  - `createNote(db, input: { day: string; kind: Note["kind"]; text: string; url: string | null; projectId: string | null; taskId: string | null }): Note`
  - `updateNote(db, id, patch: { text?: string; url?: string | null; projectId?: string | null }): Note`. A changed `projectId` moves the row in one transaction and keeps `id`, `day` and `createdAt`; it goes last in the new project. Looks for the id in both tables; a `problem` entry is not a note and throws "Note not found".
  - `deleteNote(db, id): void`
  - `listNotes(db, range?: { from: string; to: string }): Note[]`, newest day first, then newest created.
  - A `learning` note is a `learning` entry; a `result` note is an `outcome` entry. An entry's day is `loggedOn`, or else the Kuala Lumpur day of `createdAt`.
- `service.ts`: `addEntry` also accepts `url` and `loggedOn`. `deleteProject(db, id, keepNotes: boolean)`: in one transaction, when `keepNotes`, learning and outcome entries become `day_notes` rows with `projectName`, and the project's `work_log` rows get `projectName`; then the project is deleted. Without it, everything happens as today.
- `projects/schemas.ts`: `projectInput` gains `isPersonal: z.boolean().optional()`. `startFrom` copies it.
- `day/schemas.ts`: `pastDay` (a real day, today or earlier); `noteInput` (text trimmed, 1 to 2000; `url` an `httpUrl` of at most 2000, blank becomes null); `notePatchInput` (partial, without `day`, `kind` and `taskId`).
- Actions `createNoteAction(input)`, `updateNoteAction(id, patch)`, `deleteNoteAction(id)`: return an error message or null. `deleteProjectAction(id, keepNotes: boolean)`.
- `refresh()` in `tasks/actions.ts`, `projects/actions.ts` and `day/actions.ts` also revalidates `/log` and `/log/[day]` as a page.

- [ ] **Step 1: Write the failing tests** (`D = "2026-12-07"`, a Monday; `at` as in `day.test.ts`)

```ts
it("keeps one copy of a note wherever it moves", () => {
  const [p, q] = ["ETL", "BI"].map((name) => createProject(db, { name }));
  const n = createNote(db, { day: D, kind: "result", text: "20 to 3 minutes", url: null, projectId: null, taskId: null });
  const copies = () => [db.select().from(dayNotes).all().length, getProject(db, p.id)!.entries.length, getProject(db, q.id)!.entries.length];
  expect(copies()).toEqual([1, 0, 0]);
  updateNote(db, n.id, { projectId: p.id });
  expect(copies()).toEqual([0, 1, 0]);
  expect(getProject(db, p.id)!.entries[0]).toMatchObject({ kind: "outcome", loggedOn: D, createdAt: n.createdAt });
  updateNote(db, n.id, { projectId: q.id });
  expect(copies()).toEqual([0, 0, 1]);
  updateNote(db, n.id, { text: "20 to 2 minutes" }); // a tab that does not know it moved
  expect(updateNote(db, n.id, { projectId: null })).toEqual({ ...n, text: "20 to 2 minutes" });
  expect(copies()).toEqual([1, 0, 0]);
  expect(listNotes(db, { from: D, to: D })).toHaveLength(1);
});
it("lists an entry added on the project page on the Kuala Lumpur day it was added", () => {
  const p = createProject(db, { name: "ETL" });
  const e = addEntry(db, p.id, { kind: "learning", text: "L" });
  db.update(projectEntries).set({ createdAt: at("2026-12-08", "00:30") }).run(); // still 7 Dec in UTC
  expect(listNotes(db, { from: "2026-12-08", to: "2026-12-08" })).toMatchObject([{ id: e.id, projectName: "ETL" }]);
  expect(listNotes(db, { from: D, to: D })).toEqual([]);
});
it("a problem is not a note", () => {
  const e = addEntry(db, createProject(db, { name: "ETL" }).id, { kind: "problem", text: "P" });
  expect(listNotes(db)).toEqual([]);
  expect(() => updateNote(db, e.id, { text: "x" })).toThrow("Note not found");
});
it.each([true, false])("deleting a project with keepNotes %s", (keep) => {
  const p = createProject(db, { name: "ETL" });
  const t = createTask(db, { title: "A", projectId: p.id });
  addLog(db, t.id, { day: D, minutes: 30 });
  createNote(db, { day: D, kind: "learning", text: "L", url: "https://x.test/", projectId: p.id, taskId: null });
  addEntry(db, p.id, { kind: "problem", text: "P" });
  deleteProject(db, p.id, keep);
  expect(listNotes(db)).toMatchObject(keep ? [{ day: D, text: "L", url: "https://x.test/", projectId: null, projectName: "ETL" }] : []);
  expect(db.select().from(workLog).all()).toMatchObject([{ minutes: 30, projectId: null, projectName: keep ? "ETL" : null }]);
});
```

`actions.test.ts`: the signed-out table from `tasks/actions.test.ts`, over every export of `@/server/day/actions`. `createNoteAction` returns a message, and writes nothing, for a `javascript:` link, a day after today, and empty text.

`context.test.ts`: with a visible and a hidden project already present, the context is identical before and after adding a learning and a result to each, a note without a project, a planned and a wrapped `day_logs` row, and `isPersonal`. `share.test.ts`: `project.ask` for a visible project holds the note's text and not its link.

- [ ] **Step 2: Run them.** `npx vitest run src/server/day src/server/projects src/server/claude`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** Pass `true` or `false` in the existing `deleteProject` tests to match what they check. For now `DeleteProjectButton` passes `false`, which is today's behaviour; Task 6 adds the choice. Uploads are removed after the transaction, as today.
- [ ] **Step 4: Run the full checks.** Expected: pass.
- [ ] **Step 5: Commit** `Learnings and results are kept once, with or without a project`.

---

### Task 2: What a day contains

**Agent:** senior-architect.

**Files:**
- Create: `src/server/day/marks.ts`, `src/server/day/log.ts`
- Modify: `src/server/tasks/day.ts`, `src/server/day/actions.ts`
- Test: `src/server/day/marks.test.ts`, `src/server/day/log.test.ts`, `src/server/tasks/day.test.ts`

**Interfaces — Consumes:** `listNotes`, `pastDay` (Task 1); `dayPlan`, `listUnfinishedBefore`, `spanState`, `totalLogged`.

**Interfaces — Produces:**
- `marks.ts`: `markPlanned(db, day, nowMs): void`; `markWrapped(db, day, nowMs): void` (a second call keeps the first time, and neither clears the other); `getMarks(db, day): { plannedAt: number | null; wrappedAt: number | null }`; `lastOpenDay(db, today): string | null` (the latest day before today with logged time or a finished task; null when that day is wrapped).
- `tasks/day.ts`: `listDueSoon(db, today): Task[]` (not done, no start day, due by today + 3, earliest first); `openForWrap(db, today): Task[]` (`listUnfinishedBefore`, then unfinished tasks of `dayPlan` that are one-day, on their last day, or over).
- `log.ts`:
  - `type DoneItem = { task: Task | null; title: string; projectName: string | null; finished: boolean; minutes: number; steps: string[]; logs: WorkLog[] }`
  - `dayDone(db, day): DoneItem[]`: tasks finished that day, or with time logged or a step finished that day. Rows of deleted tasks have `task: null` and are grouped by title and project. Finished first, then most minutes. The minutes add up to `totalLogged(db, day)`.
  - `type RangeLog = { totalMin: number; finished: { id: string; title: string; day: string }[]; steps: { text: string; title: string; day: string }[]; learnings: Note[]; results: Note[]; projects: { id: string | null; name: string | null; personal: boolean; minutes: number }[]; days: { day: string; minutes: number; finished: number; notes: number; wrapped: boolean }[] }`
  - `rangeLog(db, from, to): RangeLog`, both days included. `projects` has the most minutes first; a deleted project keeps its own line under its kept name; `name: null` is time without a project. `days` has every day in order.
  - `type Hit = { kind: "task" | "learning" | "result"; text: string; url: string | null; day: string | null }`; `searchLog(db, q): Hit[]`: task titles, titles in `work_log` whose task is deleted, and the text and link of notes. Case is ignored for all letters, as in `listProjects`. A task's day is its latest logged or finished day, or null. Newest first, at most 100. Blank `q` gives none.
- Actions `startDayAction(day)` and `finishDayAction(day)`: take the day shown on the page, checked with `pastDay`; return an error message or null.

- [ ] **Step 1: Write the failing tests**

```ts
it("keeps the first mark, and both marks", () => {
  markPlanned(db, D, 1);
  markWrapped(db, D, 2);
  markPlanned(db, D, 3);
  expect(getMarks(db, D)).toEqual({ plannedAt: 1, wrappedAt: 2 });
  expect(getMarks(db, "2026-12-08")).toEqual({ plannedAt: null, wrappedAt: null });
});
it("finds the last day with activity that was not wrapped", () => {
  expect(lastOpenDay(db, "2026-12-14")).toBeNull();
  const t = createTask(db, { title: "A" });
  addLog(db, t.id, { day: D, minutes: 10 });
  setTaskStatus(db, t.id, "done", at("2026-12-11", "00:30")); // still 10 Dec in UTC
  expect(lastOpenDay(db, "2026-12-14")).toBe("2026-12-11");
  expect(lastOpenDay(db, "2026-12-11")).toBe(D);
  markWrapped(db, "2026-12-11", 1);
  expect(lastOpenDay(db, "2026-12-14")).toBeNull(); // older days are not brought up
});
it("lists everything done on a day, deleted tasks included", () => {
  const [a, b, c, d] = ["ticked", "worked", "stepped", "gone"].map((title) => createTask(db, { title }));
  setTaskStatus(db, a.id, "done", at(D, "10:00"));
  addLog(db, b.id, { day: D, minutes: 40 });
  addLog(db, b.id, { day: "2026-12-08", minutes: 5 });
  addStep(db, c.id, "Map the columns", at(D, "11:00"));
  addLog(db, d.id, { day: D, minutes: 15 });
  addLog(db, d.id, { day: D, minutes: 5 });
  deleteTask(db, d.id, at(D, "12:00"));
  expect(dayDone(db, D).map((i) => [i.title, i.finished, i.minutes, i.steps, i.logs.length, i.task !== null])).toEqual([
    ["ticked", true, 0, [], 0, true],
    ["worked", false, 40, [], 1, true],
    ["gone", false, 20, [], 2, false],
    ["stepped", false, 0, ["Map the columns"], 0, true],
  ]);
});
it("adds up hours per project, a deleted one included", () => {
  const [p, q] = [createProject(db, { name: "Own", isPersonal: true }), createProject(db, { name: "Old" })];
  for (const [projectId, minutes] of [[p.id, 30], [q.id, 50], [null, 10]] as const) addLog(db, createTask(db, { title: "T", projectId }).id, { day: D, minutes });
  deleteProject(db, q.id, true);
  const r = rangeLog(db, D, "2026-12-13");
  expect(r.totalMin).toBe(90);
  expect(r.projects).toEqual([
    { id: null, name: "Old", personal: false, minutes: 50 },
    { id: p.id, name: "Own", personal: true, minutes: 30 },
    { id: null, name: null, personal: false, minutes: 10 },
  ]);
  expect(r.days).toHaveLength(7);
  expect(r.days[0]).toEqual({ day: D, minutes: 90, finished: 0, notes: 0, wrapped: false });
});
it("searches titles, notes and links over all time", () => {
  addLog(db, createTask(db, { title: "CAFÉ report" }).id, { day: D, minutes: 5 });
  createNote(db, { day: "2025-01-02", kind: "learning", text: "Partitions", url: "https://x.test/cafés", projectId: null, taskId: null });
  expect(searchLog(db, "café").map((h) => [h.kind, h.day])).toEqual([["task", D], ["learning", "2025-01-02"]]);
  expect(searchLog(db, " ")).toEqual([]);
});
```

In `tasks/day.test.ts`: `listDueSoon` on `D` includes tasks due 2026-12-10 and 2026-12-01, and leaves out one due 2026-12-11, one that is done and one that has a start day. `openForWrap` on `D` lists an unfinished one-day task from last week and one from today, leaves out a week-long task on its first day, and lists it on 2026-12-11 (last day) and 2026-12-14 (over).

In `day/actions.test.ts`, with the clock at 2026-12-08 00:05: `startDayAction(D)` marks `D` and not 8 December; `finishDayAction("2026-12-09")` returns a message and writes nothing.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Compare moments with `dayStartMs` bounds, as `day.ts` does; do not convert dates in SQL.
- [ ] **Step 4: Run the full checks.** Expected: pass.
- [ ] **Step 5: Commit** `What was done, learned and logged, by day and over a range`.

---

### Task 3: Advice worked out on the laptop

**Agent:** feature-builder.

**Files:**
- Create: `src/lib/advice.ts`, `src/server/day/advice.ts`
- Test: `src/lib/advice.test.ts`, `src/server/day/advice.test.ts`

**Interfaces — Consumes:** `listNotes`, `loggedByTask`, `spanState`.

**Interfaces — Produces:**
- `lib/advice.ts`:
  - `type AdviceFacts = { ratios: number[]; moved: { title: string; times: number }[]; over: { title: string; days: number }[]; idlePersonal: string[]; noLearning: boolean; unusedResults: string[] }`
  - `adviceFor(f: AdviceFacts): { fact: string; action: string }[]`, at most three, in the order of the table. Each rule gives at most one line, about its largest value (`moved`, `over`) or its first name.
- `day/advice.ts`: `adviceFacts(db, today): AdviceFacts`.

| Rule | Facts | Text (fact / action) |
|---|---|---|
| Estimates | `ratios`: total time ÷ estimate of tasks finished in the 14 days ending today, with an estimate and with time. Needs 5 or more, and a middle value of 1.3 or more (mean of the two middle values when even) | "Half of your last 6 estimated tasks took at least 1.5 times their estimate." / "Add about 50% to your next estimates." |
| Keeps moving | `moved`: unfinished, has a start day, `movedCount` 3 or more | "“T” has moved to a later day 3 times." / "Split it into smaller steps, or drop it." |
| Over | `over`: unfinished, `spanState` over by 2 or more on `today` | "“T” is 2 days over." / "Extend it, or cut it down." |
| Personal project | `idlePersonal`: names of personal projects in progress that were created before the window, when no personal project has logged time in it. The window is the last 5 working days up to and including today | "No time on a personal project in the last 5 working days." / "Plan one short session on “P”." |
| No learnings | `noLearning`: there are 5 or more days with logged work, and no learning since the oldest of the latest 5 | "No learning noted on the last 5 days you worked." / "Write down one thing you found out, even a small one." |
| Resume | `unusedResults`: names of projects with an outcome dated in the 30 days ending today, and no resume bullet for that project created after that outcome | "“P” has a result that is not on your resume." / "Add it from the project page." |

- [ ] **Step 1: Write the failing tests**

```ts
const none: AdviceFacts = { ratios: [], moved: [], over: [], idlePersonal: [], noLearning: false, unusedResults: [] };
const count = (f: Partial<AdviceFacts>) => adviceFor({ ...none, ...f }).length;
it("speaks up at each limit and not below it", () => {
  expect(count({})).toBe(0);
  expect(count({ ratios: [1, 1, 1.3, 2, 2] })).toBe(1);
  expect(count({ ratios: [1, 1, 1.29, 2, 2] })).toBe(0);
  expect(count({ ratios: [2, 2, 2, 2] })).toBe(0);
  expect(count({ ratios: [1, 1, 1.25, 1.5, 2, 2] })).toBe(1);
});
it("gives at most three, in order, about the worst case", () => {
  const all = adviceFor({ ratios: [2, 2, 2, 2, 2], moved: [{ title: "A", times: 3 }, { title: "B", times: 5 }], over: [{ title: "C", days: 2 }], idlePersonal: ["P"], noLearning: true, unusedResults: ["Q"] });
  expect(all.map((a) => a.fact)).toEqual([
    "Half of your last 5 estimated tasks took at least 2 times their estimate.",
    "“B” has moved to a later day 5 times.",
    "“C” is 2 days over.",
  ]);
  expect(all[0].action).toBe("Add about 100% to your next estimates.");
});
```

`day/advice.test.ts`, one pair per rule, just inside and just outside, with `today = "2026-12-18"` (a Friday): finished on 2026-12-05 against 2026-12-04; `movedCount` 3 against 2, and 3 with no start day; over by 2 against 1; personal time logged on 2026-12-14 against 2026-12-11, and a project created on 2026-12-14; a learning on the fifth latest worked day against the day before it, and only 4 worked days; an outcome on 2026-11-19 against 2026-11-18, a bullet created before it, and one created after it.

- [ ] **Step 2: Run them (FAIL), implement, run again (PASS).**
- [ ] **Step 3: Run the full checks,** then **commit** `Advice from the last days, worked out on the laptop`.

---

### Task 4: Split the task row, and choices under it

**Agent:** feature-builder.

**Files:**
- Create: `src/components/tasks/useTaskActions.ts`, `src/components/tasks/TaskChoices.tsx`, `src/components/tasks/stepError.ts`
- Modify: `src/components/tasks/TaskRow.tsx`, `TaskList.tsx`, and every file that imports `stepError`

**Interfaces — Produces:**
- `useTaskActions(task: TaskView)`: the state and functions of `TaskRow` for starting, stopping, ticking, moving, extending and deleting, including the "When did you stop?" question and the undo countdown. `TaskRow` keeps only what it draws.
- `TaskChoices({ task, onMove, onPick, onExtend })`: a row of small buttons.
  - No start day: "Add to today".
  - One-day: "Today" (when it is not on today), the next working day by name, "Pick a day…", "Backlog".
  - Multi-day: "Extend by a day", "Extend by a week".
- `TaskList` and `TaskRow` take `choices?: boolean`, which shows `TaskChoices` under each unfinished row.

- [ ] **Step 1: Move the logic** into `useTaskActions`, and `stepError` into its own file, with no change in behaviour. Commit this alone: `Move the task row's actions out of its markup`.
- [ ] **Step 2: Add `TaskChoices`.** Share the next-working-day name with `DayItems`. Read `todayKL()` on click, because the page may be from yesterday. Buttons are 44px high on touch. Each button's accessible name includes the task's title.
- [ ] **Step 3: Run the full checks,** then **commit** `Day and extend buttons that can be shown under a task`.

---

### Task 5: Morning plan

**Agent:** feature-builder.

**Files:**
- Create: `src/components/day/PlanPanel.tsx`, `src/components/day/StartDayButton.tsx`, `src/components/today/TodayTasks.tsx`
- Modify: `src/app/(dashboard)/page.tsx`

**Interfaces — Consumes:** `getMarks`, `listDueSoon`, `startDayAction` (Task 2); `choices` (Task 4); `dayStats`.

- [ ] **Step 1: `TodayTasks`** holds what the "Today's tasks" tile shows now: `QuickAdd`, `OrphanAfterStops` and the list. Its "Unfinished from earlier days" part is optional.
- [ ] **Step 2: `PlanPanel`** (`id="plan"`, title "Plan your day") shows at the top of Today while `plannedAt` is null, or when the address has `?plan=1`. In order:
  1. "Left from earlier days": `listUnfinishedBefore` with `choices`
  2. "On today": `TodayTasks` without its earlier part
  3. "Due soon, no day yet": `listDueSoon` with `choices`
  4. "3h20m estimated for today", from `dayStats().estimateMin`, and the "Start my day" button

  Empty sections are left out. While the panel shows, the "Today's tasks" tile does not, so there is one quick add on the page.
- [ ] **Step 3: "Start my day"** sends the day the page was rendered for, then replaces the address with `/`. When the panel goes, focus moves to the page's heading. On failure the panel stays, with a message.
- [ ] **Step 4: Opening it again.** Once planned, a quiet "Plan" link in the tile's `action` slot goes to `/?plan=1#plan`.
- [ ] **Step 5: Run the full checks,** then **commit** `Plan the day at the top of Today`.

---

### Task 6: Adding notes, and the project page

**Agent:** feature-builder.

**Files:**
- Create: `src/components/day/NoteForm.tsx`, `src/components/day/NoteList.tsx`, `src/components/day/NoteDialog.tsx`
- Modify: `src/server/options.ts`, `src/components/tasks/{TaskEditDialog,taskDialog,TaskDialogs,TaskRow}.ts*`, `src/app/(dashboard)/page.tsx`, `src/components/projects/{ProjectForm,ProjectCard,DeleteProjectButton,EntryList}.tsx`, `src/app/(dashboard)/projects/[id]/page.tsx`, `src/server/projects/export.ts`
- Test: `src/server/projects/export.test.ts`

**Interfaces — Consumes:** the note actions and `deleteProjectAction(id, keepNotes)` (Task 1).

**Interfaces — Produces:**
- `Option` gains `hidden?: boolean`, filled by `linkOptions` for projects.
- `NoteForm({ day, kind, projects, projectId, taskId, note, onDone })`: text, link and project. With `note` it edits. `kind` left out shows a Learning or Result choice. After adding, the fields are cleared and focus returns to the text.
- `NoteList({ notes, projects })`: text, link, project name, Edit, and Delete with the existing undo countdown.
- Task dialog kind `"note"`, opened through `openTaskDialog`.

- [ ] **Step 1: `NoteForm`.** The hint for a result is "Include a number, such as “Cut report time from 20 to 3 minutes”." When the chosen project is not hidden, show "Notes on this project can reach Claude." Links open in a new tab with `rel="noopener noreferrer"`.
- [ ] **Step 2: From a task.** "Add a learning or result…" in the row's menu, for today. The project starts as the task's project. For a task with `source: "email"` it starts empty, and the form says "This task came from email. Choose a project only if the note may be kept there."
- [ ] **Step 3: From Today.** An "Add a learning or result" button beside Reminders opens the same form without a task.
- [ ] **Step 4: Projects.** `ProjectForm` gets a "Personal project" checkbox, and the project page and card show a "Personal" pill. `EntryList` shows an entry's link, and the owner's own Markdown export adds it after the text: `- L (https://x.test/)`. Write that export test first.
- [ ] **Step 5: `DeleteProjectButton`** offers "Keep its learnings and results in the Log", ticked at first for a visible project and not for a hidden one. The text under it says what goes either way: problems, links, tags and screenshots.
- [ ] **Step 6: Run the full checks,** then **commit** `Note a learning or a result from anywhere`.

---

### Task 7: Wrap-up

**Agent:** feature-builder.

**Files:**
- Create: `src/app/(dashboard)/log/[day]/page.tsx`, `src/components/day/{DoneList,FinishDay,Advice}.tsx`
- Modify: `src/components/tasks/{TimeLogDialog,taskDialog,TaskDialogs}.ts*`, `src/app/(dashboard)/page.tsx`

**Interfaces — Consumes:** `dayDone`, `openForWrap`, `getMarks`, `finishDayAction` (Task 2); `adviceFacts`, `adviceFor` (Task 3); `choices` (Task 4); `NoteForm`, `NoteList` (Task 6); `runningTasks`.

**Interfaces — Produces:** the `"time"` dialog request takes `day?: string`, the day "Add time" starts on. `TimeLogDialog` exports its `Entry` line.

- [ ] **Step 1: The page.** An address that is not a real day, or is after today, gives `notFound()`. The heading is the day in words ("Monday, 28 December 2026"), with links to the day before, the day after (not past today), the week and the month.
- [ ] **Step 2: "Done"** lists `dayDone`: the title, "finished" where true, the steps, the project, and the minutes. The minutes of a task open `TimeLogDialog` with this day. A deleted task's rows are shown as `Entry` lines. The total is shown above. For today, when a timer is running: "“T” is still running. Stop it on Today to add its time.", with a link.
- [ ] **Step 3: "Learned or researched" and "Results worth keeping":** `NoteList` and `NoteForm` for this day.
- [ ] **Step 4: "Not finished",** only for today: `openForWrap` with `choices`. Left out when empty.
- [ ] **Step 5: "Finish wrap-up"** sends the page's day. Afterwards the button is replaced by "Wrapped up", and everything stays editable. When `wrappedAt` falls on today, `Advice` shows `adviceFor(adviceFacts(db, today))`. With no advice, it shows one line: "3 tasks finished, 2 steps done, 4h10m logged.", leaving out parts that are zero, or "Nothing was logged this day." Focus moves to the advice heading.
- [ ] **Step 6: Today** gets a "Wrap up" link beside Reminders, to `/log/<today>`.
- [ ] **Step 7: Run the full checks,** then **commit** `Wrap up a day on its own page`.

---

### Task 8: Log page

**Agent:** feature-builder.

**Files:**
- Create: `src/app/(dashboard)/log/page.tsx`, `src/components/day/{RangeView,SearchResults}.tsx`
- Modify: `src/components/layout/Sidebar.tsx`

**Interfaces — Consumes:** `rangeLog`, `searchLog` (Task 2); `weekRange`, `monthRange`.

- [ ] **Step 1: The address** is `/log?view=week|month&day=YYYY-MM-DD&q=text`. Anything missing or invalid falls back to this week. Tabs use `PillNav`: Day (goes to `/log/<day>`), Week, Month. Links go to the range before and after, not past today.
- [ ] **Step 2: `RangeView`:** total time; hours per project as bars scaled to the largest, with a "Personal" pill and "No project" for time without one; one line per day up to today with its minutes, finished count, note count and "wrapped up", linking to the day; then learnings, results, finished tasks and steps. Every bar has its value as text.
- [ ] **Step 3: Search** is a GET form, so it works from the address. Results replace the range, and each links to its day; a task without a day links to `/tasks`. Say when 100 results are shown, and when nothing matches.
- [ ] **Step 4: The sidebar** gets "Log" after Tasks, with Week and Month below it. The command palette follows by itself.
- [ ] **Step 5: Run the full checks,** then **commit** `Log: weeks, months, hours per project and search`.

---

### Task 9: Reminders to plan and wrap up

**Agent:** senior-architect.

**Files:**
- Create: `src/lib/remind.ts`, `src/components/day/DayPrompt.tsx`
- Modify: `src/app/api/timer/route.ts`, `src/components/tasks/{TimerWatch.tsx,nudge.ts}`, `src/components/today/ReminderSettings.tsx`, `src/server/day/marks.ts`
- Test: `src/lib/remind.test.ts`, `src/app/api/timer/route.test.ts`, `src/components/tasks/nudge.test.ts`

**Interfaces — Consumes:** `getMarks`, `lastOpenDay` (Task 2).

**Interfaces — Produces:**
- `remind.ts`:
  - `type DayState = { today: string; planned: boolean; wrapped: boolean; worked: boolean; lastOpen: string | null }`. `worked`: time logged today, or a task finished today.
  - `type DayTimes = { plan: string | null; wrap: string | null }`: "HH:mm", or null when that reminder is off.
  - `type DayPrompt = { kind: "plan" | "wrap"; day: string; notify: boolean }`, and `promptKey(p): string`, such as `"wrap:2026-12-07"`.
  - `dayPrompt(s: DayState, times: DayTimes, nowMs: number, skipped: string[]): DayPrompt | null`. The first that applies: today's wrap-up; today's plan, unless the day is already wrapped; the wrap-up of `lastOpen`. Today's two come first, so that an old wrap-up never holds back a reminder for today. They need a working day and their time reached. `lastOpen` has no time and never notifies, because it is only for the next visit. Null when `s.today` is not today any more.
- `marks.ts`: `dayState(db, today): DayState`.
- `GET /api/timer` answers `{ running, day: DayState }`.
- Browser storage: `cc-remind-plan` and `cc-remind-wrap` (on by default), `cc-remind-plan-at` (`09:00`), `cc-remind-wrap-at` (`17:30`), `cc-day-skipped` and `cc-day-notified` (the latest 20 prompt keys each). Unreadable values count as the defaults.

- [ ] **Step 1: Write the failing tests** (`D` is a Monday)

```ts
const s: DayState = { today: D, planned: false, wrapped: false, worked: true, lastOpen: null };
const times = { plan: "09:00", wrap: "17:30" };
const ask = (hm: string, change: Partial<DayState> = {}, skipped: string[] = [], t: DayTimes = times) => {
  const p = dayPrompt({ ...s, ...change }, t, at(change.today ?? D, hm), skipped);
  return p && `${promptKey(p)}${p.notify ? "!" : ""}`;
};
it("asks for the plan in the morning and the wrap-up in the evening", () => {
  expect(ask("08:59")).toBeNull();
  expect(ask("09:00")).toBe(`plan:${D}!`);
  expect(ask("09:00", { planned: true })).toBeNull();
  expect(ask("17:30", { planned: true })).toBe(`wrap:${D}!`);
  expect(ask("17:30", { planned: true, worked: false })).toBeNull();
  expect(ask("17:30", { wrapped: true })).toBeNull();
  expect(ask("12:00", { today: "2026-12-12" })).toBeNull(); // Saturday
});
it("brings up the last open day once, without a notification", () => {
  const lastOpen = "2026-12-04";
  expect(ask("08:00", { lastOpen })).toBe("wrap:2026-12-04");
  expect(ask("09:00", { lastOpen })).toBe(`plan:${D}!`); // today comes first
  expect(ask("09:00", { lastOpen, planned: true })).toBe("wrap:2026-12-04");
  expect(ask("18:00", { lastOpen })).toBe(`wrap:${D}!`);
  expect(ask("18:00", { lastOpen, planned: true }, [`wrap:${D}`, "wrap:2026-12-04"])).toBeNull();
  expect(ask("08:00", { today: "2026-12-12", lastOpen })).toBe("wrap:2026-12-04");
});
it("follows the switches, and drops a state from yesterday", () => {
  expect(ask("18:00", { lastOpen: "2026-12-04", planned: true }, [], { plan: "09:00", wrap: null })).toBeNull();
  expect(dayPrompt(s, times, at("2026-12-08", "09:30"), [])).toBeNull();
});
```

Route: 401 when signed out; the state with no data; and `worked`, `planned`, `wrapped` and `lastOpen` after each is set. The answer holds no title except the running task's.

`nudge.test.ts`: a day prompt is notified once however often it is checked, not at all when it is skipped or `cc-notify` is off, and the second prompt of the day still is.

- [ ] **Step 2: Run them (FAIL), implement the rules, the state and the route, run again (PASS).**
- [ ] **Step 3: One check for both.** `TimerWatch` keeps the single 30-second request and passes `day` to `DayPrompt`. It runs while any of the three reminders is on. Turning off "Still working?" still hides only that one.
- [ ] **Step 4: `DayPrompt`** is a banner in the same place, hidden while the timer banner shows. Texts: "Plan your day?" with a link to `/#plan`; "Wrap up your day?" and "Friday, 4 December is not wrapped up." with a link to that day. "Not now" stores the key in `cc-day-skipped`. The plan prompt is not shown on `/`, and a wrap-up prompt not on that day's page.
- [ ] **Step 5: Windows notification** through the same checks and a lock of its own, `cc-day`, with `cc-day-notified` read and written inside it. Bodies: "Time to plan your day." and "Time to wrap up your day." Skipping in one tab stops it in all.
- [ ] **Step 6: `ReminderSettings`** gets "Plan your day" and "Wrap up" switches, each with a time field. An empty time goes back to the default.
- [ ] **Step 7: Run the full checks,** then **commit** `Reminders to plan and wrap up the day`.

---

### Task 10: Check in the browser and document

**Agent:** main session for the browser; fast-worker for the checks.

**Files:** Modify `README.md` (morning plan, wrap-up, Log, notes and what Claude can see, personal projects, reminders).

- [ ] **Step 1: Set up a throwaway app in the worktree,** as in part 1: a random `CC_PASSCODE`, its own `.env.local` and database, port 3002 through a temporary launch entry that is removed afterwards. Never the owner's files.
- [ ] **Step 2: Walk through** with throwaway data:
  - a new day shows the plan; send one old task to the next working day and one to the backlog, add a due one, start the day, open the plan again
  - add a learning from a task with a project, from an email task, and from Today; give one a project later and see one copy in the Log and on the project
  - log time, delete that task, and correct its minutes in the wrap-up
  - wrap up with a timer running and see the notice; finish, and see advice or the one-line summary; edit a note afterwards
  - open an earlier day and complete it; a future day and `/log/2026-02-31` give "not found"
  - delete a project with its notes kept, and see its name in the week's hours
  - search for a word in a title, a note and a link
  - move the reminder times to now; skip in one tab and see it close in the other
- [ ] **Step 3: Check** keyboard only, 375px width, reduced motion, no console errors, and accessible names in the page's accessibility tree.
- [ ] **Step 4: Run the full checks** and **commit** `README: planning, wrapping up and the Log`.
- [ ] **Step 5: Ask the owner** to confirm a real Windows notification for the plan and the wrap-up.
- [ ] **Step 6: Before going live,** remind the owner: stop port 3000, back up `data/` including `uploads/`, `git pull`, `npm run build`, start again.
