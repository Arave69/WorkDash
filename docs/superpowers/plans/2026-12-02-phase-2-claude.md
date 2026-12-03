# Phase 2 — Claude + Approval Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a chat slide-over backed by the local `claude` CLI, whose suggested changes appear as Approval Cards and touch the DB only when the owner clicks Accept.

**Architecture:** A server module spawns `claude -p` per message in one of two isolated modes (advice: private context, no tools; research: web tools, no private context) and streams the reply to the browser over SSE. The finished reply is split into prose plus a `suggestions` JSON block; valid items are stored as `pending`. Accept/Dismiss route handlers are the only path from Claude output to a DB write.

**Tech Stack:** Next.js 16 route handlers, `child_process.spawn`, zod, Drizzle/SQLite, `pdf-parse` + `mammoth` (resume import), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-command-center-design.md` (§6.2–6.4, §7 chat tables, §10 Growth/Resume, §11 Phase 2 done-criteria)

## Global Constraints

- Claude CLI: `C:\Users\Muhammad Ariff\.local\bin\claude.exe`, version 2.1.317. Spawn with `shell: false`; binary path from `CLAUDE_BIN` env, default `"claude"`.
- `--bare` is **not** usable: it forces `ANTHROPIC_API_KEY` auth, and the owner uses their Team subscription login.
- Advice mode: private context, `--tools ""` (no tools at all). Research mode: `--tools WebSearch,WebFetch`, `--allowedTools WebSearch,WebFetch`, **no private context**.
- Every call: `-p`, prompt on stdin, `--output-format stream-json --verbose --include-partial-messages`, `--strict-mcp-config`, `--setting-sources` value pinned by Task 1's probe, `--system-prompt-file <tmp file>` (replaces the default prompt, so no user output style; a file avoids the Windows 32k command-line limit and quoting), cwd `data/claude-cwd/` (created empty if missing).
- Timeout 180 s (`CLAUDE_TIMEOUT_MS`), kill the child when the client disconnects.
- Context summary target ≤ 2,000 tokens: hard cap 8,000 characters.
- Suggestion whitelist in Phase 2: `task.create`, `task.update`, `goal.create`, `goal.breakdown`, `plan_item.create`, `plan_item.update`, `resume_bullet.create`, `experience.create`. Research replies may only carry the create types: `task.create`, `goal.create`, `plan_item.create`. `radar_item.save` waits for Phase 3, which creates the `radar_items` table it writes to.
- Every route handler checks the session and returns 401 JSON when it is missing. Every server action still calls `requireSession()`.
- Tasks created from a suggestion get `source: "ai"`.
- New tables follow Phase 1 conventions: ULID `id`, `created_at`/`updated_at` epoch ms, FKs `ON DELETE set null` except `chat_messages.thread_id` and `suggestions.message_id`, which cascade.
- Work on branch `phase-2` cut from `main`.

## Review Focus

1. Claude reply with the `suggestions` block but trailing prose or a second block: only the first well-formed block is parsed, the rest stays prose. Owner expects no crash and no lost text. (Task 2 test `keeps text after the block as prose`.)
2. Accept clicked twice (double click, two tabs): the second call must not create the tasks again. (Task 4 test `accepting twice applies once`.)
3. A suggestion references a record the owner deleted meanwhile (`task.update` on a gone id, `goal.breakdown` on a gone goal): card turns `failed` with a readable error, nothing partial is written. (Task 4 test `missing target marks failed and writes nothing`.)
4. Claude CLI missing, logged out, or timed out: chat shows a readable error, status pill goes Offline, the owner's message is still saved. (Task 1 test `maps a non-zero exit to an error event`; Task 6 test `saves the user message when the run fails`.)
5. Resume file that is scanned (no text layer), empty, or over 5 MB: clear message, no Claude call. (Task 9 tests `rejects empty text` and `rejects files over 5 MB`.)

---

### Task 1: Claude runner

**Files:**
- Create: `src/server/claude/run.ts`, `src/server/claude/run.test.ts`, `src/server/claude/live.test.ts`
- Modify: `.env.example` (document `CLAUDE_BIN`, `CLAUDE_TIMEOUT_MS`), `.gitignore` (already ignores `data/`)

**Interfaces:**
- Produces:
  - `type ClaudeMode = "advice" | "research"`
  - `buildArgs(opts: { mode: ClaudeMode; systemPromptFile: string; resumeId?: string | null }): string[]`
  - `type StreamEvent = { type: "text"; delta: string } | { type: "done"; sessionId: string | null; text: string; isError: boolean; error?: string }`
  - `parseStreamLine(line: string): StreamEvent | null` — maps `stream_event` content_block_delta text deltas to `text`, the final `result` message to `done`; everything else `null`.
  - `runClaude(opts: { mode: ClaudeMode; systemPrompt: string; prompt: string; resumeId?: string | null; signal?: AbortSignal; onEvent: (e: StreamEvent) => void }): Promise<Extract<StreamEvent, { type: "done" }>>`
  - `lastRunStatus(): { ok: boolean; at: number | null; error?: string }` (module-level, read by the status route)

- [ ] **Step 0: Probe the isolation flags (needs the owner logged in: `claude` then `/login`).** From an empty temp dir, run one advice call with `--tools "" --strict-mcp-config --output-format stream-json --verbose` and each candidate `--setting-sources` value (`""`, then `project`). Read the `system`/`init` event. Pick the first value where `tools` is `[]`, `mcp_servers` is `[]`, no plugin entries are listed, no hook events appear, and the reply is plain prose. Ledger it as a ruling. If none qualifies, stop and ask the owner: a hook that still loads would break the protocol.
- [ ] **Step 1: Write failing tests in `run.test.ts`**
  - `buildArgs advice has no tools and no allowedTools`: contains `"--tools", ""`, contains `"--strict-mcp-config"`, has no `"--allowedTools"`, never contains `"Bash"`, `"Edit"`, `"Write"`, `"Read"`.
  - `buildArgs research allows only web tools`: `--tools` value is `"WebSearch,WebFetch"`, `--allowedTools` value is `"WebSearch,WebFetch"`.
  - `buildArgs passes --resume only when given an id`.
  - `parseStreamLine reads text deltas` (fixture line with `{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}}` → `{type:"text",delta:"Hi"}`).
  - `parseStreamLine reads the final result` (fixture `{"type":"result","is_error":false,"session_id":"s1","result":"Hi there"}` → done event with `sessionId "s1"`, `text "Hi there"`).
  - `parseStreamLine ignores junk` (`"not json"` and `{"type":"system"}` → `null`).
  - `maps a non-zero exit to an error event`: `runClaude` with `CLAUDE_BIN` pointing at `process.execPath` and args that exit 1 resolves `{isError:true}` with an `error` string, never throws. (Implement via an internal `spawnImpl` parameter defaulting to `spawn`, so the test injects a fake child.)
- [ ] **Step 2: Run** `npx vitest run src/server/claude/run.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `run.ts`.** Write the system prompt to `os.tmpdir()/cc-claude-<ulid>.txt`, delete it in `finally`. Read stdout by line (`readline`). Kill on `signal` abort and on timeout; a killed run resolves `{isError:true, error:"Timed out"}` or `"Cancelled"`. Record `lastRunStatus` on every finish.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Write `live.test.ts`**, skipped unless `CC_LIVE_CLAUDE=1`: an advice run's `init` event has `tools: []` and no MCP servers or plugins; asking "Which tools can you call? Answer NONE if none." returns text containing `NONE`; a research run's `init` lists only `WebSearch` and `WebFetch`. Run it once with `$env:CC_LIVE_CLAUDE=1; npx vitest run src/server/claude/live.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(claude): isolated claude runner with advice and research modes`.

### Task 2: Suggestion protocol

**Files:**
- Create: `src/server/claude/protocol.ts`, `src/server/claude/protocol.test.ts`

**Interfaces:**
- Consumes: `httpUrl` from `src/server/growth/schemas.ts`; `PLAN_KINDS` from the same file.
- Produces:
  - `suggestionSchema` (zod discriminated union on `type`, payload under `payload`), `type Suggestion = z.infer<typeof suggestionSchema>`, `type SuggestionType = Suggestion["type"]`
  - `RESEARCH_TYPES: readonly SuggestionType[]` = `["task.create","goal.create","plan_item.create"]`
  - `extractSuggestions(text: string, mode: ClaudeMode): { prose: string; items: Suggestion[]; invalid: number }`

Payloads (dates `YYYY-MM-DD`, ids non-empty strings, titles 1–200 chars):
| type | payload |
|---|---|
| `task.create` | `title`, `priority?` 1–3, `scheduledFor?`, `estimateMin?` 1–1440, `goalId?`, `planItemId?` |
| `task.update` | `id`, plus at least one of `priority`, `status` (todo/in_progress/done), `scheduledFor`, `estimateMin` |
| `goal.create` | `title`, `description?`, `horizon` short/long, `targetDate?` |
| `goal.breakdown` | `goalId`, `tasks`: 1–10 × `{ title, estimateMin?, priority? }` |
| `plan_item.create` | `kind` (PLAN_KINDS), `title`, `description?`, `targetDate?`, `url?` (httpUrl) |
| `plan_item.update` | `id`, at least one of `status`, `targetDate` |
| `resume_bullet.create` | `text` 1–500, `experienceId?`, `planItemId?` |
| `experience.create` | `company`, `role`, `startDate`, `endDate?`, `location?`, `bullets?`: ≤ 15 strings of 1–500 |

- [ ] **Step 1: Write failing tests**
  - `parses a valid block and strips it from prose`: prose `"Here you go."` + a ```` ```suggestions ```` block with one `goal.breakdown` of 3 tasks → `items.length 1`, `prose === "Here you go."`, `invalid 0`.
  - `rejects an unknown type`: item `{type:"task.delete",payload:{id:"x"}}` → `items []`, `invalid 1`.
  - `rejects malformed JSON`: block body `[{type:` → `items []`, `invalid 1`, prose keeps the text before the block.
  - `drops one bad item and keeps the good one`: two items, one missing `title` → `items.length 1`, `invalid 1`.
  - `research mode drops non-create types`: `task.update` in research → `items []`, `invalid 1`.
  - `rejects javascript: urls`: `plan_item.create` with `url:"javascript:alert(1)"` → `invalid 1`.
  - `keeps text after the block as prose`: prose, block, `"Thanks!"` → prose contains both sentences; a second `suggestions` block is left as text.
  - `no block returns the whole text`: `items []`, `invalid 0`.
- [ ] **Step 2: Run** `npx vitest run src/server/claude/protocol.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** First fence matching `` /```suggestions\s*\n([\s\S]*?)```/ ``; `JSON.parse` failure or a non-array counts as 1 invalid; each item validated alone with `safeParse`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(claude): suggestion protocol with whitelist validation`.

### Task 3: Chat tables

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: migration via `npm run db:generate` (new file in `drizzle/`)
- Test: `src/server/chat/chat.test.ts` (schema smoke part)

**Interfaces:**
- Produces tables and types: `chatThreads` (`title`, `adviceSessionId`, `researchSessionId`), `chatMessages` (`threadId` FK cascade, `role` user/assistant, `mode` advice/research, `content`, `invalidCount` int default 0, `isError` bool default false), `suggestions` (`messageId` FK cascade, `type`, `payload` JSON text, `status` pending/accepted/dismissed/failed default pending, `error`, `resolvedAt`). Types `ChatThread`, `ChatMessage`, `SuggestionRow`.
- Ruling to ledger: `chat_messages` gains `mode`, `invalid_count`, `is_error` beyond spec §7 — the UI labels research replies (§6.2) and shows "N suggestions could not be read" (§6.3) after reload.

- [ ] **Step 1: Failing test** `deleting a thread removes its messages and suggestions` (insert thread → message → suggestion, delete thread, both counts 0).
- [ ] **Step 2: Run** `npx vitest run src/server/chat/chat.test.ts`. Expected: FAIL.
- [ ] **Step 3: Add tables, run `npm run db:generate`.**
- [ ] **Step 4: Run.** Expected: PASS. Also `npx vitest run` → all green.
- [ ] **Step 5: Commit** `feat(db): chat threads, messages and suggestions tables`.

### Task 4: Suggestion applier

**Files:**
- Create: `src/server/suggestions/apply.ts`, `src/server/suggestions/apply.test.ts`

**Interfaces:**
- Consumes: `Suggestion` (Task 2), `suggestions` table (Task 3), `createTask`/`updateTask`/`setTaskStatus` (tasks service), `createGoal`, `createPlanItem`/`updatePlanItem`, `createBullet`, `createExperience`.
- Produces:
  - `acceptSuggestion(db: Db, id: string, nowMs: number): { status: "accepted" } | { status: "failed"; error: string } | { status: "unchanged"; current: SuggestionRow["status"] }`
  - `dismissSuggestion(db: Db, id: string, nowMs: number): { status: "dismissed" } | { status: "unchanged"; current: SuggestionRow["status"] }`
- `NewTaskInput.source` widens from `"manual"` to `"manual" | "ai"`.

- [ ] **Step 1: Failing tests**
  - `goal.breakdown creates exactly those tasks`: goal G, suggestion with 3 titled tasks → accept → `listTasks(db,{goalId:G})` has exactly those 3 titles, each `source "ai"`, suggestion `accepted` with `resolvedAt`.
  - `dismiss writes nothing`: snapshot row counts of tasks/goals/plan_items/resume_bullets/experiences, dismiss → counts equal, status `dismissed`.
  - `accepting twice applies once`: second accept returns `unchanged`, task count unchanged.
  - `missing target marks failed and writes nothing`: `goal.breakdown` on a deleted goal → `failed`, error mentions the goal, 0 tasks created.
  - `task.update status done sets completedAt` (goes through `setTaskStatus`).
  - `experience.create adds role and its bullets in one go`: 2 bullets → experience exists, 2 draft bullets under it.
  - `stored payload is re-validated`: row whose payload JSON was tampered to an invalid shape → `failed`, nothing written.
- [ ] **Step 2: Run** `npx vitest run src/server/suggestions/apply.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** One `db.transaction` per accept: re-parse the row with `suggestionSchema`, check referenced ids exist (throw a readable `Error`), call the services, set status. On throw, mark `failed` with `error.message` outside the rolled-back transaction. Only `pending` rows move.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(suggestions): applier with accept and dismiss`.

### Task 5: Context and prompts

**Files:**
- Create: `src/server/claude/context.ts`, `src/server/claude/prompts.ts`, `src/server/claude/context.test.ts`

**Interfaces:**
- Consumes: `listTasksForDay`, `listGoals`, `listPlanItems`, `todayKL`.
- Produces:
  - `buildContext(db: Db, today: string): string` — sections `TODAY'S TASKS`, `ACTIVE GOALS`, `IN-PROGRESS PLAN ITEMS`, each line starting `[id]`; capped at 8,000 chars with a final `…(truncated)` line.
  - `systemPrompt(mode: ClaudeMode, context: string | null): string` — role ("assistant to a Cloud/Data Analyst Engineer in Malaysia"), the protocol (prose first, then at most one ```` ```suggestions ```` block holding a JSON array; list the allowed types with payload fields for that mode; never claim a change was made), and in advice mode the context. Research mode must ignore `context` entirely.
  - `RESUME_IMPORT_PROMPT(text: string, existingRoles: string[]): string` in `prompts.ts`
  - `DRAFT_BULLETS_PROMPT(item: Pick<PlanItem, "id" | "kind" | "title" | "description">): string` in `src/lib/prompts.ts` (pure, no server imports, so the client button can use it)

- [ ] **Step 1: Failing tests**
  - `context lists ids of today's tasks and active goals`; `context leaves out done goals`; `context is capped at 8000 chars` (seed 300 tasks).
  - `research prompt carries no private context`: `systemPrompt("research", buildContext(db,today))` does not contain a seeded task title or any seeded id.
  - `advice prompt contains the context and only allowed types`; `research prompt lists only create types`.
- [ ] **Step 2: Run** `npx vitest run src/server/claude/context.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(claude): context summary and system prompts`.

### Task 6: Chat service and routes

**Files:**
- Create: `src/server/chat/service.ts` (extend `chat.test.ts`), `src/app/api/claude/chat/route.ts`, `src/app/api/claude/status/route.ts`, `src/app/api/suggestions/[id]/accept/route.ts`, `src/app/api/suggestions/[id]/dismiss/route.ts`, `src/app/api/routes.test.ts`
- Modify: `src/server/auth/require.ts` (add `hasSession(): Promise<boolean>`)

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces:
  - `createThread(db, title): ChatThread`, `listThreads(db): ChatThread[]` (newest first), `listMessages(db, threadId): (ChatMessage & { suggestions: SuggestionRow[] })[]`, `deleteThread(db, id)`
  - `sendMessage(db: Db, opts: { threadId: string; mode: ClaudeMode; text: string; today: string; signal?: AbortSignal; onEvent: (e: StreamEvent) => void; run?: typeof runClaude }): Promise<{ message: ChatMessage; suggestions: SuggestionRow[] }>` — saves the user message first, picks `adviceSessionId` or `researchSessionId` for `--resume`, builds the prompt (context only in advice), stores the assistant message with prose + `invalidCount` + `isError`, stores valid items as pending, saves the returned session id on the matching column, titles a new thread from the first 60 chars.
  - `POST /api/claude/chat` body `{ threadId?: string; mode: ClaudeMode; text: string (1–8000) }` → `text/event-stream` with events `thread` `{id}`, `delta` `{text}`, `done` `{message, suggestions}`, `error` `{message}`. Aborts the run on `req.signal`.
  - `GET /api/claude/status` → `{ installed: boolean; lastRun: ReturnType<typeof lastRunStatus> }` (`installed` from `claude --version`, cached 60 s).
  - `POST /api/suggestions/:id/accept|dismiss` → the applier result as JSON; 404 for unknown id.

- [ ] **Step 1: Failing tests (service, fake `run`)**
  - `research turn resumes the research session and sends no context`: fake run captures `systemPrompt` and `resumeId`; thread has both session ids → research call got `researchSessionId` and a prompt without seeded task titles.
  - `advice turn stores suggestions as pending`.
  - `saves the user message when the run fails`: fake run returns `isError` → user message saved, assistant message `isError true`, 0 suggestions.
- [ ] **Step 2: Failing tests (routes)** — mock `next/headers` cookies as in `require.test.ts`:
  - `accept returns 401 without a session`; `accept applies with a session`; `chat rejects an empty message with 400`.
- [ ] **Step 3: Run** `npx vitest run src/server/chat src/app/api`. Expected: FAIL.
- [ ] **Step 4: Implement.** Route handlers call `hasSession()` first and return `Response.json({error:"Unauthorized"},{status:401})`. Proxy is unchanged: it already redirects non-action requests without a session and checks Origin on non-GET.
- [ ] **Step 5: Run.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(chat): chat service, SSE route, status and suggestion routes`.

### Task 7: Chat UI and status pill

**Files:**
- Create: `src/components/chat/ChatProvider.tsx` (client context: `open`, `toggle()`, `ask(text, mode?)`), `ChatPanel.tsx`, `MessageList.tsx`, `ApprovalCard.tsx`, `src/components/layout/StatusPill.tsx`, `src/server/chat/describe.ts` + `describe.test.ts`
- Modify: `src/app/(dashboard)/layout.tsx` (wrap in `ChatProvider`, mount `ChatPanel` where the Phase 2 comment is), `src/components/layout/Header.tsx` (StatusPill + "Chat" button)

**Interfaces:**
- Produces: `useChat(): { open: boolean; toggle(): void; ask(text: string, mode?: ClaudeMode): void }`; `describeSuggestion(s: Suggestion, lookup: { tasks: Map<string,string>; goals: Map<string,string>; planItems: Map<string,string>; experiences: Map<string,string> }): { title: string; lines: string[] }` (pure; "before → after" lines for updates, ids replaced by titles, unknown id shown as "(deleted item)").

- [ ] **Step 1: Failing tests for `describeSuggestion`**: `task.update shows before and after priority`; `goal.breakdown lists each task under the goal title`; `unknown id shows deleted item`.
- [ ] **Step 2: Run** `npx vitest run src/server/chat/describe.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `describe.ts`, then the components.** Panel: right slide-over, `Ctrl+J` toggles, thread picker + "New chat", Research toggle (labelled; research replies get a "Research" badge), streaming text from SSE via `fetch` + `ReadableStream`, Stop button aborts. Cards: Accept/Dismiss call the routes then `router.refresh()`; accepted/dismissed/failed cards show their state; "N suggestions could not be read" note from `invalidCount`. StatusPill: polls `/api/claude/status` every 60 s, "Local Claude Connected" when installed and the last run did not fail, else "Offline" with the error as a tooltip.
- [ ] **Step 4: Run.** Expected: PASS. Then `npx tsc --noEmit` and `npm run lint` clean.
- [ ] **Step 5: Browser check** (owner logged in to claude): ask "break goal <title> into 3 tasks" → 3 cards in one `goal.breakdown` card; Accept → Goals page shows exactly those 3 linked tasks; a second request, Dismiss → no change; Research toggle on → reply labelled Research.
- [ ] **Step 6: Commit** `feat(chat): chat slide-over, approval cards and status pill`.

### Task 8: Growth "Draft resume bullet"

**Files:**
- Modify: `src/components/growth/PlanItemCard.tsx`
- Test: extend `src/server/claude/context.test.ts`

**Interfaces:**
- Consumes: `useChat().ask`, `DRAFT_BULLETS_PROMPT` from `src/lib/prompts.ts` (Task 5). The button sends `DRAFT_BULLETS_PROMPT(item)` as the user message.

- [ ] **Step 1: Failing test** `draft bullets prompt names the item, its id and asks for 2–3 resume_bullet.create items`.
- [ ] **Step 2: Run** `npx vitest run src/server/claude/context.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Button "Draft resume bullet" shown only when `status === "done"`; calls `ask(prompt, "advice")`, which opens the panel in a new thread.
- [ ] **Step 4: Run.** Expected: PASS. Browser: mark an item done → button → 2–3 bullet cards; Accept → bullets appear on Resume as drafts.
- [ ] **Step 5: Commit** `feat(growth): draft resume bullets with Claude`.

### Task 9: Resume import

**Files:**
- Create: `src/server/resume/importText.ts`, `src/server/resume/importText.test.ts`, `src/app/api/resume/import/route.ts`, `src/components/resume/ImportResume.tsx`, `src/server/resume/fixtures/sample.docx` (tiny, built in the test setup with no new dependency if possible; otherwise commit a 1-page fixture)
- Modify: `src/app/(dashboard)/resume/page.tsx` (replace the disabled "Import resume (Phase 2)" button), `package.json` (add `pdf-parse`, `mammoth`), `next.config.ts` (`serverExternalPackages` add `pdf-parse` if the build needs it)

**Interfaces:**
- Produces: `extractResumeText(buf: Buffer, filename: string): Promise<{ ok: true; text: string } | { ok: false; error: string }>` — `.pdf` via `pdf-parse`, `.docx` via `mammoth.extractRawText`; whitespace collapsed; capped at 30,000 chars.
- `POST /api/resume/import` multipart `file` → extracts, then runs `sendMessage` in a new thread, advice mode, with `RESUME_IMPORT_PROMPT(text)`; streams like the chat route. The UI opens the chat panel on that thread.

- [ ] **Step 1: Failing tests**: `rejects files over 5 MB`; `rejects unsupported extensions` (`.txt` → error naming PDF/DOCX); `rejects empty text` (PDF with no text layer → "No text found; scanned PDFs are not supported"); `extracts docx text` (fixture contains a known role title).
- [ ] **Step 2: Run** `npx vitest run src/server/resume/importText.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Install `pdf-parse` and `mammoth`. The import prompt asks for one `experience.create` per role (with its bullets) and `resume_bullet.create` only for bullets not tied to a role; existing roles from `listExperiences` are listed so Claude skips duplicates.
- [ ] **Step 4: Run.** Expected: PASS. Browser: import the owner's resume → reviewable cards; accept one role → it shows on Resume with its draft bullets. (Browser check deferred by the owner on 2026-12-03; see spec §11 "Future plan".)
- [ ] **Step 5: Commit** `feat(resume): import resume from PDF or DOCX via Approval Cards`.

### Task 10: Docs and wrap-up

**Files:** Modify `README.md` (chat, research toggle, Ctrl+J, import, `claude` must be logged in, `CC_LIVE_CLAUDE=1` live test).

- [ ] **Step 1:** Update README. Run `npx vitest run`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. Expected: all clean.
- [ ] **Step 2: Commit** `docs: phase 2 usage`.

## Done-criteria map (spec §11)

| Criterion | Proven by |
|---|---|
| "break goal X into 3 tasks" yields cards | Task 7 browser check |
| Accept creates exactly those tasks | Task 4 `goal.breakdown creates exactly those tasks` |
| Dismiss writes nothing | Task 4 `dismiss writes nothing` |
| Malformed / unknown type rejected | Task 2 `rejects an unknown type`, `rejects malformed JSON` |
| Advice calls run with no tools | Task 1 `buildArgs advice…` + live test |
| Research calls carry no private context | Task 5 + Task 6 research tests |
| No Bash/Edit/Write, global plugins ignored | Task 1 Step 0 probe + live test |
| Resume import produces reviewable cards | Deferred to a future plan (spec §11); unit tests only for now |
