# Projects phase 3: Claude Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Claude help with projects without ever seeing what the owner hid: a short project index in Claude's context, "Ask Claude" on a project or snippet, three project helpers, a new `project_entry.create` Approval Card, a record of which chats received which project, and a "from <project>" label on resume bullets.

**Architecture:** Every message that carries project or snippet content is built **on the server, inside the chat request, at send time**. The client sends only a share target (`{ kind, id }`) and the owner's question; the chat route asks a new `share.ts` module to build the text, and gets back `null` when the target is hidden or gone. The same request writes `claude_shares` rows for every project and snippet whose content went into the message. So a project hidden after the page loaded can never be sent, and every chat that received content is listed. The `claude_shares` table exists since phase 1 (no migration).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, Drizzle on better-sqlite3, zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-08-projects-design.md` (phase 3 = "Claude" under Phases; binding: Anti-goals, The single "visible to Claude" rule, Claude).

## Global Constraints

- Hard rules from CLAUDE.md: Claude output never writes to the DB, only Accept on an Approval Card (`acceptSuggestion`) does. Email-sourced tasks stay out of every Claude context. Never read `.env.local`, `data/.test-passcode` or the owner's DB. Never merge or push without the owner's consent.
- **Hide-from-Claude is airtight and tested** (client NDA content). Visibility comes only from `isProjectVisible`, `visibleProjectIds` and `isSnippetVisible` in `src/server/projects/service.ts`. Every Claude-facing path in this plan has a test that a hidden project, a hidden snippet, and a snippet linked to a hidden project are left out or refused.
- Project or snippet content is never passed from a server component to a client component as a prop, and never built in the browser. It is built in `src/server/projects/share.ts` during the chat request.
- No new npm packages. No migration (`claude_shares` exists: `src/server/db/schema.ts:300`).
- The chat route's message limit is 40,000 characters (`src/app/api/claude/chat/route.ts`); a server-built message must stay under it.
- The context total cap stays 8,000 characters; the projects section keeps its own 1,500-character share.
- Writes go through server actions with `requireSession()` and zod. Services take a `Db` and are tested against `createDb(":memory:")`.
- Keep LF line endings. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never run `npm run build` in the owner's folder or touch port 3000; browser checks run from this worktree on port 3002 with a throwaway database.

## Review Focus

1. **A project hidden after its page loaded.** The owner clicks Ask Claude on a stale page. The message must be refused with "This is hidden from Claude." and no chat created. (Task 2 test; Task 3 route.)
2. **A snippet that is visible by its own flag but linked to a hidden project.** It must be left out of a visible project's Ask message, and Ask on the snippet itself must be refused. (Task 2 tests.)
3. **Problem text with line breaks or control characters** in the context index or a share message. The index stays one line per project. (Task 1 test.)
4. **"Find similar past problems" with a long history.** The message stays under 40,000 characters, newest projects first, whole projects only, hidden projects never included, and every included project gets a share row. (Task 2 test.)
5. **A pending `project_entry.create` card whose project is then hidden.** Accept refuses it, and its card no longer shows the entry text. (Task 4 tests.)

---

### Task 1: Project index in Claude's context

**Files:**
- Modify: `src/server/claude/context.ts`
- Modify: `src/server/claude/context.test.ts`

**Interfaces:**
- Consumes: `visibleProjectIds`, `yearsLabel` from `service.ts`; `projectTags`, `tags`, `projectEntries` tables.
- Produces: the `CURRENT PROJECTS` section becomes `PROJECTS`. One line per **visible** project of any status, newest `updatedAt` first: `[id] name (Status, years): tag1, tag2; problems: first problem; second problem; third problem`. Drop `: tags` when there are none and `; problems: …` when there are none. At most 3 problems, each cut to 80 characters with `…`. Every field goes through `oneLine`. Whole lines only, within `PROJECTS_MAX_CHARS = 1500`.

- [ ] **Step 1: Update the tests in `context.test.ts`** ("buildContext projects"):
  - A done project and a planned project now appear (only visible ones).
  - A hidden project never appears, nor its tags or problem text.
  - The line format, with tags and the first 3 problems, the 4th left out, a long problem cut to 80 characters with `…`.
  - A problem containing `\n` and ` ` stays on one line.
  - Newest `updatedAt` first; the section stays at or under 1,500 characters, cut at whole lines.
  - The header reads `PROJECTS`.
- [ ] **Step 2: Run** `npx vitest run src/server/claude/context.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/server/claude`. Expected: PASS.
- [ ] **Step 5: Commit** `Claude context: index line for every visible project`.

### Task 2: Share messages built on the server

**Files:**
- Create: `src/server/projects/share.ts`
- Create: `src/server/projects/share.test.ts`
- Modify: `src/server/projects/schemas.ts` (share input schema)

**Interfaces:**
- Consumes: `getProject`, `isProjectVisible`, `visibleProjectIds`, `isSnippetVisible` (`service.ts`), `getSnippet` (`snippets.ts`), `DRAFT_PROJECT_BULLETS_PROMPT` (`src/lib/prompts.ts`), the `claudeShares` and `chatThreads` tables.
- Produces:
  - `SHARE_KINDS = ["project.ask", "project.outcomes", "project.similar", "project.bullets", "snippet.ask"] as const` and `shareInput = z.object({ kind: z.enum(SHARE_KINDS), id: idInput })` in `schemas.ts`.
  - `type ShareMessage = { text: string; projectIds: string[]; snippetIds: string[] }`.
  - `buildShareMessage(db, share: z.output<typeof shareInput>, question: string): ShareMessage | null`. It returns `null` when the target project or snippet is missing or not visible. `projectIds` and `snippetIds` list every project and snippet whose content is in `text`.
  - `recordShares(db, threadId: string, m: ShareMessage): void` inserts one `claude_shares` row per id.
  - `sharedChats(db, target: { projectId: string } | { snippetId: string }): { id: string; title: string }[]`, distinct threads, newest first.
- Message content (the builder's call, written here so tests can pin it):
  - `project.ask`: the owner's `question`, then the project's name, status, years, context, summary, tags, problems with fixes, learnings, outcomes, link labels and URLs, and each **visible** linked snippet (title, language, "How to adapt", code cut to 3,000 characters with `…(cut)`). Hidden snippets are left out entirely, not even their titles.
  - `snippet.ask`: the `question`, then title, language, "How to adapt" and the code cut to 12,000 characters.
  - `project.outcomes`: this project's learnings and problems with fixes, then an instruction to propose 1–5 outcomes as `project_entry.create` cards with `"kind": "outcome"` and this `projectId`, and to write nothing else into the database.
  - `project.similar`: this project's problems, then the problems and fixes of every **other visible** project, newest `updatedAt` first, one project block at a time while the whole text stays under 38,000 characters. It ends with an instruction to say which past fixes apply. Projects with no problems are skipped and not recorded.
  - `project.bullets`: `DRAFT_PROJECT_BULLETS_PROMPT(project, outcomes)`, the same text the phase-1 button sent.

- [ ] **Step 1: Write the failing tests in `share.test.ts`:**
  - Each kind returns `null` for a hidden project, for a missing id and, for `snippet.ask`, for a snippet whose own flag is off but which is linked to a hidden project.
  - `project.ask` leaves out a hidden snippet's title and code, and keeps a visible one, with its code cut at 3,000.
  - `project.similar`:
    - It leaves out every hidden project.
    - It lists newest first.
    - It stays under 38,000 characters when 30 projects each have 2,000 characters of problems.
    - `projectIds` equals exactly the projects whose blocks are in the text.
  - `project.outcomes` contains `project_entry.create` and the project id.
  - `recordShares` plus `sharedChats` returns the thread once, even for two shares; deleting the thread removes its shares (cascade).
  - `project.bullets`: visible, hidden after `updateProject`, unknown id (the same cases as the phase-1 `projectBulletsPrompt` tests).
- [ ] **Step 2: Run** `npx vitest run src/server/projects/share.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Leave `projectBulletsPrompt` and `draftBulletsPromptAction` in place; Task 5 deletes both with their only caller.
- [ ] **Step 4: Run** `npx vitest run src/server/projects`. Expected: PASS.
- [ ] **Step 5: Commit** `Share messages: project and snippet content built on the server, with share records`.

### Task 3: Chat route and chat panel carry a share

**Files:**
- Modify: `src/app/api/claude/chat/route.ts`
- Modify: `src/server/chat/service.ts` (only if `sendMessage` needs the built text passed through)
- Modify: `src/components/chat/ChatProvider.tsx`
- Modify: `src/components/chat/ChatPanel.tsx`
- Test: `src/server/chat/chat.test.ts` (or a new `src/server/chat/share-route.test.ts` for the helper below)

**Interfaces:**
- Consumes: `shareInput`, `buildShareMessage`, `recordShares` (Task 2).
- Produces:
  - The route body gains `share?: shareInput`. With `share`:
    - The mode is forced to `"advice"`, and `text` (the owner's question, 1–2,000 characters) goes to `buildShareMessage`.
    - `null` gives a `409` with `{ error: "This is hidden from Claude." }`, before any thread is created.
    - Otherwise the built text is what gets stored and sent. `recordShares` runs with the thread id before the stream starts.
  - Put that branch in a testable helper `prepareChatText(db, body): { text: string; share: ShareMessage | null } | { error: string; status: number }` in `src/server/chat/service.ts`. The route stays thin.
  - `ChatCtx.ask(text, mode?, share?: { kind; id })` passes `share` through to `send`, which posts it.
  - `ChatCtx.openThread(id: string)` opens the panel on that thread (ChatPanel registers a handler as it does for `ask`).
  - On a `409`, the panel shows the error text and keeps the question.

- [ ] **Step 1: Write the failing tests for `prepareChatText`:**
  - Without `share`, the text passes through unchanged.
  - With a visible project, it returns the built text and the share.
  - With a hidden project, it returns `{ error: "This is hidden from Claude.", status: 409 }`.
  - A question over 2,000 characters is rejected by the schema.
- [ ] **Step 2: Run them. Expected: FAIL.**
- [ ] **Step 3: Implement the helper, the route, `ask` with `share`, and `openThread`.**
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 5: Commit** `Chat: share targets built and recorded at send time; open a thread by id`.

### Task 4: `project_entry.create` Approval Card

**Files:**
- Modify: `src/server/claude/protocol.ts`, `src/server/claude/prompts.ts` (`PAYLOADS`), `src/server/suggestions/apply.ts`, `src/server/chat/describe.ts`
- Test: `src/server/suggestions/apply.test.ts`, `src/server/chat/describe.test.ts`, `src/server/claude/protocol.test.ts`

**Interfaces:**
- Consumes: `entryInput` (`src/server/projects/schemas.ts`), `addEntry(db, projectId, input)`, `needVisibleProject` in `apply.ts`, `Lookup.projects` (null = hidden).
- Produces:
  - Suggestion `{ type: "project_entry.create", payload: { projectId: id, kind: "learning" | "problem" | "outcome", text, solution? } }`. The payload reuses `entryInput`'s rules; `solution` is kept only for `problem`.
  - It is allowed in advice mode only (not in `RESEARCH_TYPES`).
  - `PAYLOADS` entry: `{"projectId": id, "kind": "learning"|"problem"|"outcome", "text": string, "solution"?: string (problems only)}`.
  - `apply`: `needVisibleProject(db, projectId)` then `addEntry`.
  - `describe`:
    - Visible project: title `Add an outcome to "<project name>"` (or learning, or problem); lines are the text, `Fix: <solution>` for a problem, and `projectLine`.
    - Hidden project: title `Add an entry to a hidden project`, lines `[projectLine]` only, never the text.
    - Removed project: title `Add an entry to a removed project`.

- [ ] **Step 1: Write the failing tests:**
  - The protocol parses a valid card and rejects a missing `projectId`, an unknown kind, and empty text.
  - `acceptSuggestion` adds the entry. It refuses a hidden project with "Project is hidden from Claude", including a card created while the project was visible and hidden before Accept. It refuses a missing project.
  - `describe`: visible, hidden (no text in title or lines) and removed.
  - The research prompt does not list the type.
- [ ] **Step 2: Run** `npx vitest run src/server/claude src/server/suggestions src/server/chat`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the same. Expected: PASS.**
- [ ] **Step 5: Commit** `Approval Card: project_entry.create, refused for hidden projects`.

### Task 5: Ask Claude buttons and project helpers

**Files:**
- Create: `src/components/projects/AskClaudeButton.tsx`
- Create: `src/components/projects/ProjectHelpers.tsx`
- Delete: `src/components/projects/DraftBulletsButton.tsx` (replaced by a helper)
- Modify: `src/server/projects/actions.ts` (delete `draftBulletsPromptAction`)
- Modify: `src/server/projects/service.ts` and `src/server/projects/projects.test.ts` (delete `projectBulletsPrompt` and its tests; `share.test.ts` covers `project.bullets`)
- Modify: `src/app/(dashboard)/projects/[id]/page.tsx`, `src/app/(dashboard)/projects/code/[id]/page.tsx`

**Interfaces:**
- Consumes: `useChat().ask(text, "advice", share)`, `isProjectVisible`, `getSnippet().visible`.
- Produces:
  - `AskClaudeButton({ target: { kind: "project" | "snippet"; id: string }, visible: boolean })`.
    - Not visible: a disabled button with `title="Hidden from Claude"` and visible text "Ask Claude". The spec wants it both shown and disabled.
    - Visible: it opens a `Dialog` with a question `Textarea` (max 2,000), prefilled with "What should I reuse from this for a new project?" for a project and "How do I adapt this for a new project?" for a snippet. Send calls `ask(question, "advice", { kind: "project.ask" | "snippet.ask", id })` and closes the dialog.
  - `ProjectHelpers({ projectId, visible })`: three buttons that send `project.outcomes`, `project.similar` and `project.bullets` with fixed questions ("Draft outcomes", "Find similar past problems", "Draft resume bullets"). When not visible they are disabled with `title="Hidden from Claude"`.
  - Project page header: Ask Claude and the helpers replace `DraftBulletsButton`. Snippet page header: Ask Claude next to Copy.
  - No project or snippet text is passed to these components: ids and the `visible` flag only.

- [ ] **Step 1: Build the components and wire both pages.** Delete `DraftBulletsButton`, `draftBulletsPromptAction` and `projectBulletsPrompt` (with its tests); grep that nothing else imports them.
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `Ask Claude on projects and snippets; outcome, similar-problem and bullet helpers`.

### Task 6: Hide switch lists the chats that received the content

**Files:**
- Modify: `src/components/projects/HideSwitch.tsx`
- Create: `src/components/projects/SharedChats.tsx`
- Modify: `src/app/(dashboard)/projects/[id]/page.tsx`, `src/app/(dashboard)/projects/code/[id]/page.tsx`

**Interfaces:**
- Consumes: `sharedChats(db, target)` (Task 2), `useChat().openThread(id)` (Task 3), `deleteThreadAction(threadId)` (`src/server/chat/actions.ts`).
- Produces:
  - `HideSwitch` gains an optional `chats?: { id: string; title: string }[]` and `indexNote?: boolean`.
  - When `hidden` is true and `chats` is not empty, it renders `SharedChats`: "Hiding applies from now on. These chats already received this content:", then each chat title with **Open** (`openThread`) and **Delete** (confirm "Delete this chat and its cards?", then `deleteThreadAction`, then `router.refresh()`).
  - When `hidden` is true and `indexNote` is set (projects only), it also says "Chats from before you hid it may include its index line: name, tags and problem titles."
  - The pages pass `chats={sharedChats(...)}`; the project page also passes `indexNote`.

- [ ] **Step 1: Build `SharedChats` and wire `HideSwitch` and both pages.**
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `Hide switch: list chats that already received the content`.

### Task 7: "from <project>" label on resume bullets

**Files:**
- Modify: `src/components/resume/BulletList.tsx`, `src/components/resume/ExperienceSection.tsx`, `src/app/(dashboard)/resume/page.tsx`

**Interfaces:**
- Consumes: `ResumeBullet.projectId`; a `Map`/record of project id to name built on the resume page from a plain select of `projects` (id, name).
- Produces: `BulletList` gains `projectNames: Record<string, string>`. A bullet with a `projectId` that has a name shows a small muted "from <name>" label linking to `/projects/<id>`. This is the owner's own page, so hidden projects show their name too.

- [ ] **Step 1: Wire the names through and render the label.**
- [ ] **Step 2: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 3: Commit** `Resume: show which project a bullet came from`.

### Task 8: Check it in the browser

- [ ] **Step 1: Run** `npx tsc --noEmit`, `npm run lint`, `npm test`. Expected: clean, all pass.
- [ ] **Step 2: Start this worktree on port 3002** with a throwaway `DATABASE_PATH` under `data/verify/`, through a temporary `projects-verify-3002` entry in `Simulation/.claude/launch.json`. The owner signs in. Never type the passcode. Remove the entry (restore the file exactly), `data/verify/` and the copied `.env.local` afterwards.
- [ ] **Step 3: Check, reading the network request body to the chat route rather than Claude's reply:**
  - Ask Claude on a visible project posts only `{ share, text: question }`, and the thread's first message contains the project content.
  - Hide the project, then click Ask on the stale page: the response is `409`, no chat is created, and the panel shows "This is hidden from Claude."
  - On a hidden project, Ask and the helpers are disabled with the "Hidden from Claude" tooltip.
  - After hiding, the switch lists the chat; Open opens it and Delete removes it from the list.
  - A snippet linked to a hidden project: Ask is disabled.
  - The resume bullet from "Add to resume" shows "from <project>".
  - At 375px wide, the project and snippet pages don't scroll sideways.
- [ ] **Step 4:** Do not judge Claude's answers. If the local Claude CLI is not connected, check the request bodies, the 409 and the share list only, and say so.
