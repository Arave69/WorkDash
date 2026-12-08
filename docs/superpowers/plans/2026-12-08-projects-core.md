# Projects core (phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Projects area (projects with problems and fixes, learnings, outcomes, links, tags, a hide-from-Claude switch, tool pages, search, start-from and Markdown export), move Growth's existing projects into it, and keep everything that worked for Growth projects working.

**Architecture:** New Drizzle tables plus one generated schema migration and one hand-written data migration. A `src/server/projects/` module (service, zod schemas, export, actions) follows the Growth module's pattern. Server-component pages under `src/app/(dashboard)/projects/`, client components under `src/components/projects/`. One visibility rule in the service guards every Claude-facing path.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Drizzle ORM + better-sqlite3, zod, Tailwind 4, Radix (`radix-ui`), lucide-react, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-projects-design.md` (phase 1 of 4). Phases 2–4 get their own plans after this one merges to main.

## Global Constraints

- Hard rules from CLAUDE.md: Claude output never writes to the DB; only Accept on an Approval Card does. Email-sourced tasks stay out of every Claude context. Never read or print `.env.local`, `data/.test-passcode` or the owner's DB contents.
- No new npm packages.
- Every write is a server action that calls `requireSession()` first and parses input with zod, like `src/server/growth/actions.ts`.
- Links accept only http(s): reuse `httpUrl` from `src/server/growth/schemas.ts`.
- Dates are `YYYY-MM-DD` strings: reuse `dateInput` from `src/server/tasks/schemas.ts`.
- UI uses the glass system: `HudPanel`, `PillNav` + `navTabCls`, `hud-strip`, `PageTitle`, the shadcn `Dialog`, `Button`, `Input`, `Textarea`. No raw hex colours in components.
- Status labels: `planned` → "Planned", `in_progress` → "Current", `done` → "Done".
- Never run `npm run build` in this folder: port 3000 is the owner's `next start` server and serves `.next`.
- Browser verification uses a separate empty database (Task 10), never the owner's `data/command-center.db`.
- Every task ends green on `npx tsc --noEmit`, `npm run lint` and `npm test`.
- Files touched by Python or sed keep their line endings: run `python "C:/Users/MUHAMM~1/AppData/Local/Temp/claude/s/133557568849/scratchpad/fix_eol.py"` after such edits.
- Commit steps run only once the owner has approved per-task commits on branch `projects`. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Hiding a project must also hide** its linked snippets (sticky flag) and its linked tasks from `buildContext`. A test in Task 2 and a test in Task 5.
2. **Tag spelling:** "Python", " python " and "PYTHON" are one tag; a blank tag is ignored. A test in Task 2.
3. **Search input with `%`, `_` or quotes** matches literally and never errors. A test in Task 3.
4. **Deleting a project** removes its entries, links and tag links, but keeps its tasks and resume bullets with `project_id` set to null. A test in Task 2.
5. **Migrating a database with no Growth projects**, or a project item with no url and a deleted goal, succeeds and changes nothing else. A test in Task 1.

---

### Task 1: Tables and the Growth move

**Files:**
- Modify: `src/server/db/schema.ts` (new tables, two new columns, exported types)
- Create: `drizzle/0003_<generated>.sql` via `npm run db:generate`
- Create: `drizzle/0004_move_growth_projects.sql` via `npx drizzle-kit generate --custom --name=move_growth_projects`
- Test: `src/server/db/projects-migration.test.ts`

**Interfaces:**
- Produces tables, exactly as the spec's "Data model": `projects`, `projectEntries`, `projectLinks`, `snippets`, `projectSnippets`, `tags`, `projectTags`, `snippetTags`, `claudeShares`; columns `tasks.projectId`, `resumeBullets.projectId` (FK `projects.id`, `onDelete: "set null"`). Booleans are `integer("…", { mode: "boolean" }).notNull().default(false)`. `tags.key` is unique. `claude_shares`: `id`, `thread_id` (FK `chat_threads.id`, cascade), `project_id` (FK cascade, nullable), `snippet_id` (FK cascade, nullable), `created_at`.
- Produces types: `Project`, `ProjectEntry`, `ProjectLink`, `Snippet`, `Tag` (`$inferSelect`), `ProjectStatus = Project["status"]`, `EntryKind = ProjectEntry["kind"]`.

- [ ] **Step 1: Write the failing test.** Add a helper `migrateTo(sqlite, lastTag)` in the test file. It reads `drizzle/meta/_journal.json`, runs each `.sql` file up to and including `lastTag`, split on `--> statement-breakpoint`, with `sqlite.exec`. Tests:
  - `moves project plan items into projects, keeping ids`: migrate to `0003…`. Insert with raw SQL:
    - a goal `g1`;
    - plan items `p1` (kind project, status done, completed_at = 2025-03-01 noon UTC, url `https://x.test`, goal_id `g1`, description "OEE dashboard"), `p2` (kind project, planned, no url, target_date `2026-12-31`) and `s1` (kind skill);
    - a task `t1` with `plan_item_id = 'p1'`, and a resume bullet `b1` with `plan_item_id = 'p1'`;
    - pending suggestions: one `task.create` and one `resume_bullet.create` with `payload.planItemId = 'p1'`, and one `plan_item.update` with `payload.id = 'p2'`.
    
    Then run `0004…` and assert:
    - `projects` has `p1` (name = title, summary "OEE dashboard", status `done`, end_date `2025-03-01`, goal_id `g1`) and `p2` (target_date `2026-12-31`, end_date null);
    - `project_links` has one row for `p1`, label "Link", url `https://x.test`;
    - `plan_items` has only `s1`;
    - `t1.project_id = 'p1'` and `t1.plan_item_id` is null, and the same for `b1`;
    - both create suggestions now have `payload.projectId = 'p1'` and no `planItemId`;
    - the update suggestion has status `failed` and error "Moved to Projects".
  - `migration is a no-op without Growth projects`: insert only a skill item and one task, run `0004`, and assert the row counts are unchanged.
  - `createDb(":memory:")` still opens (all migrations apply in order).

- [ ] **Step 2: Run** `npx vitest run src/server/db/projects-migration.test.ts`. Expected: FAIL (no `0003`/`0004` files).

- [ ] **Step 3: Add the tables to `schema.ts`, run `npm run db:generate`, then create the custom migration** and write its SQL in this order:
  1. `INSERT INTO projects … SELECT … FROM plan_items WHERE kind = 'project'`, with `end_date` = `date(completed_at / 1000, 'unixepoch')` when status is done.
  2. Insert the links.
  3. Update `tasks` and `resume_bullets`.
  4. Rewrite the suggestions with `json_set` / `json_remove` on `$.payload.planItemId`, only where status is `pending`.
  5. Mark pending `plan_item.update` suggestions on moved ids failed, with `resolved_at` set.
  6. `DELETE FROM plan_items WHERE kind = 'project'`.
  
  Separate the statements with `--> statement-breakpoint`.

- [ ] **Step 4: Run** the test file. Expected: PASS. Then `npm test`. Expected: all pass.

- [ ] **Step 5: Commit** `schema.ts`, `drizzle/`, and the test: "Projects tables and the move of Growth projects".

---

### Task 2: Projects service: records, tags and the visibility rule

**Files:**
- Create: `src/server/projects/schemas.ts`, `src/server/projects/service.ts`
- Test: `src/server/projects/projects.test.ts`

**Interfaces:**
- Consumes: Task 1 tables and types.
- Produces, in `schemas.ts`:
  - `PROJECT_STATUSES = ["planned","in_progress","done"] as const`;
  - `STATUS_LABEL: Record<ProjectStatus,string>`;
  - `projectInput` (`name` 1–200 chars trimmed; `summary` ≤300; `context` ≤200; `status`; `startDate`, `endDate`, `targetDate` as `dateInput`; `goalId` as `idInput.nullable()`; `hiddenFromClaude` boolean; all optional except `name`);
  - `projectPatchInput = projectInput.partial()`;
  - `entryInput` (`kind`, `text` 1–2000, `solution` ≤4000 nullable optional);
  - `linkInput` (`label` 1–80, `url: httpUrl`);
  - `tagNamesInput = z.array(z.string().max(40)).max(30)`.
- Produces, in `service.ts`:
  - `createProject(db, input): Project`;
  - `updateProject(db, id, patch): Project`. Setting `hiddenFromClaude: true` also sets `hiddenFromClaude` on every linked snippet.
  - `deleteProject(db, id): void`;
  - `getProject(db, id): ProjectDetail | null`, where `ProjectDetail = { project, entries: ProjectEntry[] (by kind, then sort_order), links, tags: Tag[], snippets: Snippet[], tasks: Task[] }`;
  - `addEntry(db, projectId, input): ProjectEntry` (appends at max sort_order + 1 within its kind);
  - `updateEntry(db, id, patch: { text?: string; solution?: string | null }): ProjectEntry`;
  - `deleteEntry(db, id): void`;
  - `moveEntry(db, id, dir: "up" | "down"): void` (swaps with its neighbour of the same kind; no-op at the ends);
  - `addLink(db, projectId, input): ProjectLink`, `deleteLink(db, id): void`;
  - `tagKey(name: string): string` (trim, collapse inner spaces, lower-case);
  - `setProjectTags(db, projectId, names: string[]): Tag[]` (blank names are dropped; existing tags are reused by key; the display name is the first spelling seen);
  - `isProjectVisible(p: Pick<Project,"hiddenFromClaude">): boolean`;
  - `visibleProjectIds(db): Set<string>`;
  - `isSnippetVisible(db, snippetId): boolean` (own flag false and every linked project visible);
  - `linkSnippet(db, projectId, snippetId): void` (sets the snippet's flag when the project is hidden);
  - `countCurrentProjects(db): number` (status `in_progress`).

- [ ] **Step 1: Write the failing tests** (`createDb(":memory:")` per test):
  - `creates a project with defaults`: status `planned`, `hiddenFromClaude` false.
  - `entries keep order per kind and move up and down`: three problems, `moveEntry(second, "up")`, and the order follows.
  - `tags with different spelling are one tag`: `setProjectTags(p, ["Python", " python ", "PYTHON", "", "ThingsBoard"])` returns 2 tags, keys `python` and `thingsboard`, display "Python".
  - `hiding a project hides its snippets for good`: link a snippet, `updateProject(p, { hiddenFromClaude: true })`, delete the project. `isSnippetVisible` stays false.
  - `linking a snippet to a hidden project hides it`.
  - `a snippet is hidden when any linked project is hidden`: one visible and one hidden project, so `isSnippetVisible` is false.
  - `deleting a project keeps tasks and bullets unlinked`: a task and a bullet with `projectId`, delete the project. Both rows remain with `projectId` null; entries, links and project_tags rows are gone.

- [ ] **Step 2: Run** `npx vitest run src/server/projects/projects.test.ts`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement `schemas.ts` and `service.ts`** with the signatures above. Each throws `Project <id> not found` on a missing id, like `src/server/tasks/service.ts`'s `get()`.

- [ ] **Step 4: Run** the test file, then `npm test`. Expected: PASS.

- [ ] **Step 5: Commit**: "Projects service: projects, entries, links, tags, visibility".

---

### Task 3: Finding projects: list, search, tool pages, start-from, export

**Files:**
- Create: `src/server/projects/export.ts`
- Modify: `src/server/projects/service.ts`
- Test: `src/server/projects/find.test.ts`, `src/server/projects/export.test.ts`

**Interfaces:**
- Consumes: Task 2 service and types.
- Produces:
  - `listProjects(db, filter: { status?: ProjectStatus; q?: string; tagKey?: string }): ProjectSummary[]`, where `ProjectSummary = { project: Project; tags: Tag[]; years: string | null; match: string | null }`. Results are ordered by `updatedAt` desc. `q` is case-insensitive over name, summary, context, tag names, entry text and solution. `match` is the first problem whose text or solution matched, else null.
  - `yearsLabel(p: Pick<Project,"startDate"|"endDate"|"targetDate"|"status">): string | null`: "2025", or "2023–2025". A current project with only a start date is "2024–now".
  - `toolPage(db, key: string): { tag: Tag; projects: ProjectSummary[]; snippets: Snippet[]; years: string | null } | null`.
  - `startFrom(db, sourceId: string, name: string): Project`: a new `planned` project with the source's context, tags and `hiddenFromClaude` (snippet links are copied in phase 2).
  - In `export.ts`: `projectMarkdown(d: ProjectDetail, opts: { includeCode: boolean }): string`.

- [ ] **Step 1: Write the failing tests.** In `find.test.ts`:
  - `search matches problems and says which one`: a project with problem "Modbus timeout" and fix "Raise poll interval"; `q: "poll"` returns it with `match` "Modbus timeout".
  - `search treats % and _ literally`: `q: "50%"` finds a project whose summary contains "50%" and not one that only contains "50"; `q: "'"` doesn't throw.
  - `status and tag filters combine`.
  - `yearsLabel` cases: start 2023-01-01, end 2025-06-01 → "2023–2025"; both in 2025 → "2025"; current with start 2024 → "2024–now"; none → null.
  - `tool page lists projects and years`: two projects tagged ThingsBoard (2023 and 2025) give `years` "2023–2025"; an unknown key gives null.
  - `start from copies context, tags and hidden flag but no entries, links or snippets`.
  
  In `export.test.ts`:
  - `export has the sections in order`: the headings appear in this order: `# Indkom`, `## Stack`, `## Problems and fixes`, `## What I learned`, `## Outcomes`, `## Links`, `## Code`.
  - `code is left out unless asked`: with a linked snippet, `includeCode: false` lists only its title; `true` adds a fenced block tagged with the snippet's language.
  - Empty sections are omitted.

- [ ] **Step 2: Run** both test files. Expected: FAIL.

- [ ] **Step 3: Implement** them. Search uses SQL `LIKE ? ESCAPE '\'` with `%`, `_` and `\` escaped in `q`, and parameters only.

- [ ] **Step 4: Run** both files, then `npm test`. Expected: PASS.

- [ ] **Step 5: Commit**: "Projects search, tool pages, start-from and Markdown export".

---

### Task 4: Growth gives up projects; sidebar gains Projects

**Files:**
- Modify: `src/server/growth/schemas.ts` (`PLAN_KINDS` without `"project"`; `KIND_LABEL` likewise), `src/server/db/schema.ts` (`plan_items.kind` enum without `"project"`), `src/server/claude/prompts.ts:8` (the `plan_item.create` kind list), `src/components/layout/Sidebar.tsx` (Growth subs, new Projects item), `src/app/(dashboard)/layout.tsx` (counts), and any test that creates a `kind: "project"` plan item (`grep -rn '"project"' src`).
- Test: `src/server/growth/growth.test.ts`, `src/server/suggestions/apply.test.ts`

**Interfaces:**
- Consumes: `countCurrentProjects` (Task 2).
- Produces: a sidebar item in `NAV_GROUPS` → Workspace, placed after Growth: `{ href: "/projects", label: "Projects", icon: FolderKanbanIcon, subs: [{ query: "status=in_progress", label: "Current", dot: "bg-brand", isDefault: true }, { query: "status=done", label: "Done", dot: "bg-success" }, { query: "status=planned", label: "Planned", dot: "bg-text-muted" }] }`. Counts entry `"/projects": { n: countCurrentProjects(db), label: "current" }`.

- [ ] **Step 1: Write the failing test** in `growth.test.ts`: `planItemInput rejects kind project` (`safeParse({ kind: "project", title: "x" }).success === false`). Also in `src/server/suggestions/apply.test.ts`: `a pending plan_item.create of kind project is refused`: insert the suggestion row directly, call `acceptSuggestion`, and expect "Stored suggestion is no longer valid" with no plan item written.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Make the changes listed under Files.** Drop the Growth "Projects" sub. Fix tests that used kind project, changing them to `"achievement"` where the kind doesn't matter.
- [ ] **Step 4: Run** `npx tsc --noEmit` and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit**: "Growth hands projects to the Projects area".

---

### Task 5: Claude sees projects through the one visibility rule

**Files:**
- Modify: `src/server/claude/context.ts`, `src/server/claude/protocol.ts:20,63`, `src/server/suggestions/apply.ts:27-33,57-62`, `src/server/claude/prompts.ts` (payload docs), `src/lib/prompts.ts`
- Test: `src/server/claude/context.test.ts`, `src/server/suggestions/apply.test.ts`

**Interfaces:**
- Consumes: `visibleProjectIds`, `isProjectVisible` (Task 2).
- Produces:
  - `task.create` and `resume_bullet.create` payloads accept `projectId: ref`.
  - `apply` checks the project exists (`need(db, "project", …)`) and throws "Project is hidden from Claude" for a hidden project.
  - `DRAFT_PROJECT_BULLETS_PROMPT(p: Pick<Project,"id"|"name"|"summary">, outcomes: string[]): string`, with the same rules text as `DRAFT_BULLETS_PROMPT`, asking for `resume_bullet.create` with `projectId`.
  - The context gains a section `CURRENT PROJECTS` with lines `[id] name (Current, years)` for visible `in_progress` projects, capped at 1,500 characters.

- [ ] **Step 1: Write the failing tests.** In `context.test.ts`:
  - `lists current visible projects`.
  - `leaves out hidden projects and tasks linked to them`: a hidden project "Indkom NDA" and today's task "Fix Indkom calc" linked to it. Neither string appears.
  - `project section cannot crowd out tasks`: 40 long-named projects. Today's task still appears, and the section is ≤1,500 characters.
  
  In `apply.test.ts`:
  - `task.create with projectId links the task`.
  - `resume_bullet.create to a hidden project is refused`: throws /hidden from Claude/ and no bullet is written.
- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement** it. Filter today's tasks with `t.projectId == null || visible.has(t.projectId)`, next to the existing email filter.
- [ ] **Step 4: Run** both test files and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit**: "Claude sees visible projects only; project links on task and bullet cards".

---

### Task 6: Tasks and resume bullets link to projects

**Files:**
- Modify:
  - `src/server/tasks/service.ts` (`NewTaskInput`, `TaskPatch` gain `projectId`);
  - `src/server/tasks/schemas.ts` (`taskPatchInput.projectId: idInput.nullable()`);
  - `src/server/resume/service.ts` (`createBullet` input gains `projectId`);
  - the resume bullet action and its zod schema;
  - `src/server/options.ts` (`linkOptions` returns `projects: Option[]` for non-done projects);
  - `src/components/tasks/TaskEditDialog.tsx`;
  - `src/components/tasks/TaskRow.tsx`, `TaskList.tsx`;
  - `src/components/tasks/QuickAdd.tsx` (optional `projectId` prop);
  - every `TaskList`/`TaskRow` caller.
- Test: `src/server/tasks/tasks.test.ts`, `src/server/resume/resume.test.ts`

**Interfaces:**
- Produces:
  - `linkOptions(db): { goals: Option[]; planItems: Option[]; projects: Option[] }`;
  - `TaskRow`/`TaskList` gain a `projects: Option[]` prop;
  - the task dialog gains a "Project" select after "Goal";
  - the task row's meta line shows the project name as a link to `/projects/<id>`.

- [ ] **Step 1: Write the failing tests:** `updateTask sets and clears projectId`; `createBullet stores projectId`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the changes and thread `projects` through every caller (`grep -rn "planItems={" src`).
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: PASS.
- [ ] **Step 5: Commit**: "Tasks and resume bullets link to projects".

---

### Task 7: Projects list page

**Files:**
- Create: `src/server/projects/actions.ts`, `src/app/(dashboard)/projects/page.tsx`, `src/components/projects/ProjectCard.tsx`, `src/components/projects/ProjectForm.tsx` (create and edit dialog), `src/components/projects/ProjectSearch.tsx`

**Interfaces:**
- Consumes: Tasks 2–3 service and schemas.
- Produces, in `actions.ts` (each calls `requireSession()`, parses with zod, then `revalidatePath("/projects")`, `revalidatePath("/projects/[id]", "page")`, `/tasks`, `/resume` and `/`):
  - `createProjectAction(input) → { id }`;
  - `updateProjectAction(id, patch)`;
  - `deleteProjectAction(id)`;
  - `addEntryAction(projectId, input)`, `updateEntryAction(id, patch)`, `deleteEntryAction(id)`, `moveEntryAction(id, dir)`;
  - `addLinkAction(projectId, input)`, `deleteLinkAction(id)`;
  - `setTagsAction(projectId, names)`;
  - `startFromAction(sourceId, name) → { id }`;
  - `exportProjectAction(id, includeCode) → string`.
- `ProjectForm({ project?, goals, trigger })`: fields name, summary, context, status, start, end and target dates, goal. On create it navigates to `/projects/<id>`.

- [ ] **Step 1: Build `page.tsx`.** It's a server component that reads `searchParams` `status` (default `in_progress`), `q` and `tag`.
  - Page strip: `PageTitle` "Projects" with `FolderKanbanIcon`, the `New project` form trigger, and `PillNav` tabs Current / Done / Planned with counts.
  - `ProjectSearch`: a GET form with input `q`, keeping `status`.
  - Active tag chip with a clear link.
  - A grid (`grid gap-4 xl:grid-cols-2`) of `ProjectCard`s.
  - Empty states: "No current projects yet." / "Nothing matches “<q>”."
- [ ] **Step 2: Build `ProjectCard`.** It's an `article.hud-panel.hud-lift` linking to `/projects/<id>` and shows:
  - name and status pill;
  - years;
  - summary;
  - tag chips linking to `/projects/tags/<key>`;
  - when `match` is set, a muted line "Problem: <match>";
  - an `EyeOffIcon` with sr-only text "Hidden from Claude" when hidden.
- [ ] **Step 3: Run** `npx tsc --noEmit` and `npm run lint`. Expected: clean.
- [ ] **Step 4: Commit**: "Projects list with tabs, search and tag filter".

---

### Task 8: Project page

**Files:**
- Create: `src/app/(dashboard)/projects/[id]/page.tsx`, `src/components/projects/EntryList.tsx`, `src/components/projects/TagEditor.tsx`, `src/components/projects/LinkList.tsx`, `src/components/projects/HideSwitch.tsx`, `src/components/projects/StartFromDialog.tsx`, `src/components/projects/ExportDialog.tsx`, `src/components/projects/AddToResumeDialog.tsx`

**Interfaces:**
- Consumes: Task 7 actions; `getProject`; `listExperiences` (`src/server/resume/service.ts`); `createBulletAction` with `projectId` (Task 6); `useChat().ask` with `DRAFT_PROJECT_BULLETS_PROMPT` (Task 5).
- `EntryList({ projectId, kind, entries })`: inline add form, edit in place, delete (with the existing undo pattern used on task rows), and up/down buttons. When `kind === "problem"` the form has two fields, "Problem" and "How I solved it". When `kind === "outcome"` each row has "Add to resume".
- `HideSwitch({ project })`: a `button[aria-pressed]` labelled "Hide from Claude". (Phase 3 adds the list of earlier chats.)

- [ ] **Step 1: Build the page.** It calls `notFound()` for an unknown id.
  - Header strip: name, status pill, years, context, `TagEditor`, `LinkList`, `HideSwitch`, and an action row: Edit (`ProjectForm`), "Start a project like this" (`StartFromDialog`), Export (`ExportDialog` with "Include code" off by default, Copy and Download `.md`), Delete (confirm dialog).
  - Then `HudPanel`s in this order: "Problems → Fixes", "What I learned", "Outcomes", "Tasks" (the project's tasks rendered with the existing `TaskList`, plus `QuickAdd` with a new `projectId` prop, Task 6).
  - Visible projects also get a "Draft resume bullets with Claude" button.
- [ ] **Step 2: Build `AddToResumeDialog`.** It holds an experience `select` ("No experience" allowed) and an editable textarea prefilled with the outcome text. It creates a draft bullet with `projectId`.
- [ ] **Step 3: Run** `npx tsc --noEmit` and `npm run lint`. Expected: clean.
- [ ] **Step 4: Commit**: "Project page: entries, tags, links, hide switch, start-from, export".

---

### Task 9: Tool pages

**Files:**
- Create: `src/app/(dashboard)/projects/tags/[key]/page.tsx`

**Interfaces:**
- Consumes: `toolPage` (Task 3), `ProjectCard` (Task 7).

- [ ] **Step 1: Build the page.** It calls `notFound()` for an unknown key.
  - Strip: `PageTitle` with the tag name and `TagIcon`, the line "Used <years> in <n> project(s)", and a back link to `/projects`.
  - A grid of `ProjectCard`s.
  - A "Code" panel listing snippet titles, or "No code saved with this tag yet." (snippet cards arrive in phase 2).
- [ ] **Step 2: Run** `npx tsc --noEmit` and `npm run lint`. Expected: clean.
- [ ] **Step 3: Commit**: "Tool pages: every project that used a tag".

---

### Task 10: Whole-branch check and browser verification

**Files:**
- Modify: `../.claude/launch.json` (add a `command-center-verify-3002` entry: `npm --prefix command-center run dev -- -p 3002`, env `DATABASE_PATH=data/verify/command-center.db`). Remove the entry and delete `data/verify/` at the end.

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npm run lint`, `npm test` and the Impeccable detector on `src/components/projects` and `src/app/(dashboard)/projects`. Expected: clean, and all tests pass.
- [ ] **Step 2: Start `command-center-verify-3002`**, which uses a fresh empty database (the owner may need to sign in on the pane once). Create projects named "Indkom" and "Sample", tag them, and add problems, learnings and outcomes. Then check:
  - search finds a fix by a word in it;
  - the tag link opens the tool page with years;
  - start-from copies tags;
  - export with and without code;
  - "Add to resume" creates a draft bullet on `/resume`;
  - a task added on the project shows the project on `/tasks`;
  - after hiding, the card shows the eye-off icon and the "Draft resume bullets" button is gone;
  - the layout works at 375px and 1280px with no horizontal scroll.
- [ ] **Step 3: Stop the server**, delete `data/verify/` and the launch entry.
- [ ] **Step 4: Tell the owner, before they pull this onto port 3000,** to back up `data/command-center.db` first. The Growth move runs on their real data the first time the app opens it.
