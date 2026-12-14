# Projects phase 2: Code library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the owner a shared code library: snippets they can create, tag, search, copy in one click, edit, hide from Claude, and link to any number of projects.

**Architecture:** Phase 1 already created the `snippets`, `project_snippets` and `snippet_tags` tables, `linkSnippet`, `isSnippetVisible` and the sticky hiding rule. Phase 2 adds a snippet service next to the project service, server actions in the existing projects actions file, two pages (`/projects/code` and `/projects/code/[id]`), and a "Code used" panel on the project page. No migration and no Claude-facing path: the Ask buttons and the context index come in phase 3.

**Tech Stack:** Next.js 16 App Router (server components and server actions), React 19, TypeScript, Tailwind 4, Drizzle on better-sqlite3, zod, Vitest, CodeMirror (the existing `CodeEditor`).

**Spec:** `docs/superpowers/specs/2026-12-08-projects-design.md` (phase 2 is the line "Code library" under Phases; the library is described under Goals, Pages and navigation, and The single "visible to Claude" rule).

## Global Constraints

- Hard rules from CLAUDE.md stand: Claude output never writes to the DB; never read or print `.env.local`, `data/.test-passcode` or the owner's DB contents; never merge or force-push without the owner's consent.
- No new npm packages. The editor highlights SQL and Python only (`@codemirror/lang-sql`, `@codemirror/lang-python`); other languages show as plain monospaced text.
- No migration. The tables exist since phase 1 (`drizzle/0003_mean_archangel.sql`).
- Writes go through server actions with `requireSession()` and zod input schemas (see `src/server/projects/actions.ts`). Services take a `Db` and are unit-tested against `createDb(":memory:")`.
- The soft glass design system: `HudPanel`, `PillNav`, `hud-strip`, `hud-pill`, `Button`, `Input`, `Textarea`, `Dialog` from `src/components/ui/`. The sidebar's `NAV_GROUPS` in `src/components/layout/Sidebar.tsx`.
- Hiding is sticky: linking a snippet to a hidden project, or hiding a project, sets the snippet's own flag. Unlinking or deleting the project never clears it. Only the owner turns it back on. A snippet is visible to Claude only when its own flag is false **and** every linked project is visible (`isSnippetVisible`).
- Copying a snippet is one click from the library and from the project page (spec anti-goal "Code buried behind clicks").
- Port 3000 is the owner's `next start` server. Never run `npm run build` in the owner's folder; browser checks run from this worktree on port 3002 with a throwaway `DATABASE_PATH`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A snippet that is hidden only because a linked project is hidden.** The owner opens it and expects to see that it is hidden from Claude, and why, even though its own switch is off. (Task 3 test; Task 5 shows the reason.)
2. **Search text with mixed case and non-ASCII** ("CAFÉ" for "café", "Excel" for "excel"). Same as phase-1 project search, matched in JS. (Task 1 test.)
3. **Language spelled differently** ("Python", " python ", "PY"). The filter must treat "Python" and "python" as one language, and highlighting must work for both. (Task 1 test; Task 5 mapping.)
4. **Code that is whitespace-sensitive** (Python indentation, trailing newline). Saving must store the code exactly as typed, not trimmed. (Task 1 test.)
5. **Deleting a project or unlinking a snippet** must leave the snippet in the library, still hidden if it was hidden. (Task 1 test.)

---

### Task 1: Snippet service

**Files:**
- Create: `src/server/projects/snippets.ts`
- Create: `src/server/projects/snippets.test.ts`
- Modify: `src/server/projects/schemas.ts` (add snippet schemas)
- Modify: `src/server/projects/service.ts` (extract the tag upsert so projects and snippets share it)

**Interfaces:**
- Consumes: `linkSnippet(db, projectId, snippetId)`, `isSnippetVisible(db, snippetId)`, `tagKey(name)` from `service.ts`; tables `snippets`, `projectSnippets`, `snippetTags`, `tags`, `projects`.
- Produces:
  - `snippetInput` and `snippetPatchInput` (zod) in `schemas.ts`.
  - `SnippetSummary = { snippet: Snippet; tags: Tag[]; projects: { id: string; name: string }[] }`.
  - `SnippetDetail = SnippetSummary & { visible: boolean }`.
  - `createSnippet(db, input: z.output<typeof snippetInput>, projectId?: string): Snippet`. With `projectId` it links in the same transaction, through `linkSnippet`, so sticky hiding applies.
  - `updateSnippet(db, id, patch: z.output<typeof snippetPatchInput>): Snippet`.
  - `deleteSnippet(db, id): void`.
  - `getSnippet(db, id): SnippetDetail | null`.
  - `setSnippetTags(db, id, names: string[]): Tag[]`.
  - `unlinkSnippet(db, projectId, snippetId): void`.
  - `listSnippets(db, filter: { q?: string; language?: string }): SnippetSummary[]`, newest `updatedAt` first.
  - `snippetLanguages(db): string[]`, distinct non-null languages, sorted.
  - In `service.ts`: exported `upsertTags(tx, names: string[]): Tag[]` (trim, collapse spaces, dedupe by key, first spelling wins, create missing). `setProjectTags` and `setSnippetTags` both use it; `setProjectTags` behaviour is unchanged.

- [ ] **Step 1: Add the schemas to `schemas.ts`**

`snippetInput`: `title` trimmed, 1–200; `language` optional, trimmed and lower-cased, max 30, empty becomes `null`; `code` 1–200000 characters, **not trimmed**, refused when it is only whitespace; `adaptNotes` optional, trimmed, max 5000, empty becomes `null`; `hiddenFromClaude` optional boolean. `snippetPatchInput = snippetInput.partial()`.

- [ ] **Step 2: Write the failing tests in `snippets.test.ts`**

```ts
it("stores code exactly as typed", () => {
  const s = createSnippet(db, snippetInput.parse({ title: "t", code: "  x = 1\n" }));
  expect(s.code).toBe("  x = 1\n");
});
it("refuses whitespace-only code", () => {
  expect(() => snippetInput.parse({ title: "t", code: "  \n" })).toThrow();
});
it("lower-cases and trims the language", () => {
  expect(snippetInput.parse({ title: "t", code: "x", language: " Python " }).language).toBe("python");
});
it("creating from a hidden project links it and hides it", () => {
  const p = createProject(db, { name: "p", hiddenFromClaude: true });
  const s = createSnippet(db, snippetInput.parse({ title: "t", code: "x" }), p.id);
  expect(getSnippet(db, s.id)!.projects.map((x) => x.id)).toEqual([p.id]);
  expect(getSnippet(db, s.id)!.snippet.hiddenFromClaude).toBe(true);
});
it("unlinking keeps the snippet and keeps it hidden", () => {
  // link to hidden project, unlink: snippet still exists, own flag still true, visible false
});
it("deleting a project keeps its snippets", () => {
  // link, deleteProject: getSnippet still returns it with projects []
});
it("getSnippet reports visible false when only a linked project is hidden", () => {
  // own flag false, project hidden after link via direct db update of projects.hiddenFromClaude
  // expect(d.snippet.hiddenFromClaude).toBe(false); expect(d.visible).toBe(false)
});
it("search matches title, tags, adapt notes and code, ignoring case", () => {
  // four snippets, one per field; listSnippets(db, { q: "EXCEL" }) finds each; "café" finds "CAFÉ"
});
it("language filter matches whatever case was typed", () => {
  // language "Python" stored as "python"; listSnippets(db, { language: "Python" }) finds it
});
it("snippet tags share the project tag list", () => {
  // setProjectTags(p, ["Python"]); setSnippetTags(s, ["python"]) -> same tag id
});
it("deleteSnippet removes its links and tag rows", () => {});
```

- [ ] **Step 3: Run them to see them fail**

Run: `npx vitest run src/server/projects/snippets.test.ts`
Expected: FAIL, `snippets.ts` does not exist.

- [ ] **Step 4: Implement `snippets.ts` and extract `upsertTags`**

Search folds case in JS, like `listProjects` (ruling R8 in phase 1): SQLite `LIKE` only folds ASCII. The `language` filter is lower-cased before comparing. `getSnippet().visible` comes from `isSnippetVisible`. Every function that takes an id throws `Snippet <id> not found` for an unknown id, like `service.ts`.

- [ ] **Step 5: Run the tests**

Run: `npx vitest run src/server/projects`
Expected: PASS, including the existing `projects.test.ts` and `find.test.ts` (tag behaviour unchanged).

- [ ] **Step 6: Commit**

```bash
git add src/server/projects/snippets.ts src/server/projects/snippets.test.ts src/server/projects/schemas.ts src/server/projects/service.ts
git commit -m "Snippets service: create, edit, tag, search, link and unlink"
```

### Task 2: Project search and start-from use snippets

**Files:**
- Modify: `src/server/projects/service.ts` (`listProjects`, `startFrom`)
- Modify: `src/server/projects/find.test.ts`

**Interfaces:**
- Consumes: `getProject(db, id).snippets`, `linkSnippet`.
- Produces: `listProjects` also matches linked snippet titles; `ProjectSummary.match` is the problem line when the hit is in a problem or fix, else `Code: <snippet title>` when the hit is only in a snippet title, else `null`. `startFrom` links the new project to the source's snippets.

- [ ] **Step 1: Change the tests in `find.test.ts`**

- Rename the test "start from copies context, tags and hidden flag but no entries, links or snippets" to "start from copies context, tags, hidden flag and snippet links but no entries or links". It now expects `d.snippets.map((s) => s.id)` to equal the source's.
- Add "search matches a linked snippet title": project with no other match, snippet "Daily Excel report" linked; `listProjects(db, { q: "excel" })` returns it with `match` `"Code: Daily Excel report"`.
- Add "a problem match wins over a snippet match for the shown line".

- [ ] **Step 2: Run to see them fail**

Run: `npx vitest run src/server/projects/find.test.ts`
Expected: FAIL on the three tests.

- [ ] **Step 3: Implement** in `listProjects` and `startFrom`. Update the `startFrom` doc comment (it says snippet links come in phase 2).

- [ ] **Step 4: Run** `npx vitest run src/server/projects`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/projects/service.ts src/server/projects/find.test.ts
git commit -m "Projects: search snippet titles, start-from copies snippet links"
```

### Task 3: Snippet actions, and the hide switch and tag editor for snippets

**Files:**
- Modify: `src/server/projects/actions.ts`
- Modify: `src/components/projects/HideSwitch.tsx`
- Modify: `src/components/projects/TagEditor.tsx`
- Modify: `src/app/(dashboard)/projects/[id]/page.tsx` (new props only)

**Interfaces:**
- Consumes: Task 1 service functions and schemas.
- Produces (all `"use server"`, each calls `requireSession()` first and parses ids with `idInput`):
  - `createSnippetAction(input, projectId?: string): Promise<{ id: string }>`
  - `updateSnippetAction(id, patch): Promise<void>`
  - `deleteSnippetAction(id): Promise<void>`
  - `setSnippetTagsAction(id, names): Promise<void>` (names parsed with `tagNamesInput`)
  - `linkSnippetAction(projectId, snippetId): Promise<void>`
  - `unlinkSnippetAction(projectId, snippetId): Promise<void>`
  - `refresh()` also revalidates `/projects/code` and `/projects/code/[id]` (`"page"`) and `/projects/tags/[key]` (`"page"`).
  - `HideSwitch({ target: { kind: "project" | "snippet"; id: string; hidden: boolean }, reason?: string })`. It calls `updateProjectAction` or `updateSnippetAction`. When `reason` is set and `hidden` is false, it shows `reason` as muted text under the switch (used in Task 5 for "Hidden from Claude because it is linked to a hidden project.").
  - `TagEditor({ target: { kind: "project" | "snippet"; id: string }, tags })`. It calls `setTagsAction` or `setSnippetTagsAction`.
  - Fix the minor parked in phase 1 while touching `HideSwitch`: its accessible name must contain its visible text (WCAG 2.5.3). Drop the fixed `aria-label`; the visible text plus `aria-pressed` names it.

- [ ] **Step 1: Add the actions.** Inputs are parsed with `snippetInput` / `snippetPatchInput`. These are thin wrappers over tested services, like the phase-1 actions; no new test file.
- [ ] **Step 2: Generalise `HideSwitch` and `TagEditor`,** then update the project page to the new props.
- [ ] **Step 3: Run** `npx tsc --noEmit`, `npm run lint` and `npm test`. Expected: clean, all pass.
- [ ] **Step 4: Commit**

```bash
git add src/server/projects/actions.ts src/components/projects/HideSwitch.tsx src/components/projects/TagEditor.tsx "src/app/(dashboard)/projects/[id]/page.tsx"
git commit -m "Snippet actions; hide switch and tag editor work for snippets"
```

### Task 4: Library page, snippet card and the sidebar entry

**Files:**
- Create: `src/app/(dashboard)/projects/code/page.tsx`
- Create: `src/components/projects/SnippetCard.tsx`
- Create: `src/components/projects/CopyCodeButton.tsx`
- Create: `src/components/projects/NewSnippetDialog.tsx`
- Modify: `src/app/(dashboard)/projects/tags/[key]/page.tsx` (snippet cards instead of plain titles)
- Modify: `src/components/layout/Sidebar.tsx`

**Interfaces:**
- Consumes: `listSnippets`, `snippetLanguages`, `createSnippetAction`, `toolPage(db, key).snippets`. The tag page maps each to `getSnippet(db, s.id)` for its card, so `service.ts` does not import `snippets.ts` (that would be a circular import).
- Produces:
  - `CopyCodeButton({ code: string; label?: string })`: copies with `navigator.clipboard.writeText`, then shows "Copied" for 2 seconds; shows "Could not copy" on failure. Follow the copy pattern in `src/components/resume/CopyResume.tsx`.
  - `SnippetCard({ s: SnippetSummary })`: title (links to `/projects/code/[id]`), language pill, tags (link to `/projects/tags/${encodeURIComponent(key)}`), "How to adapt" text (clamped to 3 lines), "Used in" project links, and `CopyCodeButton`. Copy is on the card itself, never behind a click.
  - `NewSnippetDialog({ projectId?: string })`: fields title, language, code (`Textarea`, monospaced), "How to adapt". On success without `projectId` it navigates to `/projects/code/<id>`; with `projectId` it closes and stays (the project page refreshes). Errors show inline and keep what was typed.
  - Page `/projects/code`: `hud-strip` with the title "Code library", `NewSnippetDialog`, a search form (`?q=`) like `ProjectSearch`, and language filter pills (`?language=`, "All" first) from `snippetLanguages`. A grid of `SnippetCard`. Empty states: "No snippets yet. Save one with New snippet." and "No snippets match."
  - Sidebar: the Projects sub list gains "Code library". `Sub` gets an optional `href`; a sub with `href` is on when the pathname starts with it. The status subs are on only when the pathname is exactly `/projects`, so "Current" is not lit on the library page.

- [ ] **Step 1: Build the components and page.** Use `PageProps<"/projects/code">` after `npx next typegen` (it writes only `.next/types` in this worktree; it is not a build).
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit**

```bash
git add "src/app/(dashboard)/projects/code/page.tsx" src/components/projects/SnippetCard.tsx src/components/projects/CopyCodeButton.tsx src/components/projects/NewSnippetDialog.tsx "src/app/(dashboard)/projects/tags/[key]/page.tsx" src/components/layout/Sidebar.tsx
git commit -m "Code library page, snippet cards and sidebar entry"
```

### Task 5: Snippet editor page

**Files:**
- Create: `src/app/(dashboard)/projects/code/[id]/page.tsx`
- Create: `src/components/projects/SnippetEditor.tsx`
- Create: `src/components/projects/DeleteSnippetButton.tsx`
- Modify: `src/components/lab/CodeEditor.tsx`

**Interfaces:**
- Consumes: `getSnippet`, `updateSnippetAction`, `deleteSnippetAction`, `HideSwitch`, `TagEditor`, `CopyCodeButton`.
- Produces:
  - `CodeEditor` props become `lang: "sql" | "python" | null` and `onRun?: () => void`. `null` loads no language extension (plain text). Without `onRun` the Mod-Enter keymap is not added. The aria-label is `${lang ?? "code"} editor`. Lab's call is unchanged.
  - `editorLang(language: string | null): "sql" | "python" | null`: `"sql"`, `"python"` and `"py"` map to themselves (`"py"` to `"python"`); anything else is `null`. Lives in `src/components/projects/SnippetEditor.tsx`.
  - `SnippetEditor({ snippet })`: inputs for title, language and "How to adapt", the `CodeEditor`, and Save. Save is disabled until something changes and while saving; a failed save keeps the edits and shows an inline error. A `beforeunload` warning while there are unsaved edits.
  - Page `/projects/code/[id]`: `notFound()` for an unknown id. `hud-strip` with a back link to `/projects/code`, the title, `CopyCodeButton`, `HideSwitch` (with `reason` "Hidden from Claude because it is linked to a hidden project." when `visible` is false and the own flag is false), `TagEditor`, and `DeleteSnippetButton` (confirm dialog, then navigates to `/projects/code`). Below: `SnippetEditor`, then a "Used in" `HudPanel` listing linked projects as links.

- [ ] **Step 1: Write a failing test for `editorLang`** in `src/components/projects/editor-lang.test.ts`. If the component file cannot be imported in Vitest's node environment, move `editorLang` to `src/lib/editor-lang.ts` and test it there.

```ts
expect(editorLang("python")).toBe("python");
expect(editorLang("py")).toBe("python");
expect(editorLang("sql")).toBe("sql");
expect(editorLang("bash")).toBeNull();
expect(editorLang(null)).toBeNull();
```

- [ ] **Step 2: Run** `npx vitest run editor-lang`. Expected: FAIL.
- [ ] **Step 3: Implement** the `CodeEditor` change, `editorLang`, `SnippetEditor`, `DeleteSnippetButton` and the page.
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 5: Commit**

```bash
git add "src/app/(dashboard)/projects/code/[id]/page.tsx" src/components/projects/SnippetEditor.tsx src/components/projects/DeleteSnippetButton.tsx src/components/lab/CodeEditor.tsx src/lib/editor-lang.ts src/components/projects/editor-lang.test.ts
git commit -m "Snippet editor page with plain-text mode for other languages"
```

(Add only the `editorLang` files that exist.)

### Task 6: "Code used" on the project page

**Files:**
- Create: `src/components/projects/ProjectSnippets.tsx`
- Modify: `src/app/(dashboard)/projects/[id]/page.tsx`

**Interfaces:**
- Consumes: `getProject(db, id).snippets`, `listSnippets(db, {})` for the picker, `linkSnippetAction`, `unlinkSnippetAction`, `NewSnippetDialog`, `CopyCodeButton`.
- Produces: a `HudPanel` titled "Code used" (`CodeIcon`, `tag` = count) placed after Outcomes and before Tasks, as the spec orders. Panel `index` values after it shift by one.
  - Each linked snippet: title linking to its editor page, language pill, "How to adapt" (clamped), `CopyCodeButton`, and Unlink (no confirm; it only removes the link).
  - "Link a snippet": a select of snippets not already linked, then Link. When this project is hidden, a line under the picker says "Snippets linked here become hidden from Claude." (sticky rule).
  - `NewSnippetDialog projectId={p.id}`.
  - Empty state: "No code linked yet."

- [ ] **Step 1: Build `ProjectSnippets` and add the panel.**
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit**

```bash
git add src/components/projects/ProjectSnippets.tsx "src/app/(dashboard)/projects/[id]/page.tsx"
git commit -m "Project page: Code used panel with copy, link, unlink and new snippet"
```

### Task 7: Check it in the browser

**Files:** none changed unless a check fails.

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 2: Start this worktree on port 3002** with `DATABASE_PATH` under the worktree's `data/verify/` (a throwaway database), using a temporary `projects-verify-3002` entry in `Simulation/.claude/launch.json`. Remove the entry and `data/verify/` afterwards. Never touch port 3000.
- [ ] **Step 3: Check these on the running app:**
  - New snippet from the library opens its editor; code with indentation and a trailing newline saves unchanged.
  - Search finds a snippet by code text, by tag and by "How to adapt", ignoring case; the language pills filter.
  - Copy works from a library card and from the project page in one click.
  - The project page links, unlinks and creates a snippet; the library card's "Used in" shows the project.
  - Hiding the project shows the snippet as hidden from Claude, and it stays hidden after unlinking.
  - A `bash` snippet shows as plain text; a `python` snippet is highlighted.
  - Project search finds a project by a linked snippet title; Start a project like this copies the snippet links.
  - Sidebar: "Code library" is lit on `/projects/code`, "Current" is not.
  - 375px wide: no sideways scroll on the library, editor and project pages.
- [ ] **Step 4:** Fix any failure in the task that owns the code, then re-run Step 1.
