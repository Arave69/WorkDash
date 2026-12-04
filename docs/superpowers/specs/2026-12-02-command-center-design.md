# Work, Knowledge & Resume Command Center — Design

Date: 2026-12-02
Status: Approved by owner 2026-12-02

## 1. Intent

A personal, single-user dashboard for a Cloud / Data Analyst Engineer. It does three jobs:

1. Run the working day: today's tasks, estimates vs. actual time, goals.
2. Grow skills and the resume: track skills, certifications, portfolio projects and achievements, and turn finished milestones into impact-focused resume bullets.
3. Keep sharp: a live AI/tech news radar and a hands-on Cloud & Data practice lab.

An AI chat panel backed by the owner's local Claude Code CLI (Team subscription) gives advice and proposes changes. Every proposed change appears as an Approval Card. Nothing is written until the owner clicks Accept.

Why: the owner wants to automate manual tracking, increase their knowledge, and improve their resume, with privacy first and zero ongoing cost.

## 2. Goals, non-goals, anti-goals

Goals
- Runs entirely on one Windows laptop, free forever (open-source stack only, no paid tiers, no cloud accounts except an optional free Google Cloud project for Phase 4).
- All data stays on the laptop in one SQLite file.
- AI never writes to the database. Only the owner's Accept click does.
- Eye-safe dark UI, themed through CSS variables so the owner can restyle it later.

Non-goals
- Access from phone or other devices. No tunnel, no CORS to a hosted domain, no public URL.
- Multi-user support.
- Automatic cloud backup (owner copies the DB file; see §9).
- Writing to Gmail or Drive in any way.

Anti-goals (would count as failure even if it "works")
- Any path where Claude, a web page, or an email can change data or run commands on the laptop without the owner clicking.
- Ingesting the whole inbox or whole Drive.
- Pure white text, glowing body text, or glare.
- A recurring cost appearing later.

## 3. Constraints

- OS: Windows 11. Node v24, npm 11, git available.
- Claude: the `claude` CLI already installed and logged in under the owner's Team subscription. The app spends no API credits of its own.
- The owner's global Claude Code setup has always-on plugins and hooks (e.g. caveman, ponytail, superpowers). These must NOT apply to the app's Claude calls, or replies will be terse and the JSON protocol may break (§6.3).
- Google OAuth app in "Testing" mode refreshes tokens only for 7 days. Owner must reconnect weekly unless their Workspace admin allows an "Internal" app.

## 4. Approaches considered

| | A. Hosted (original spec) | B. Fully local (chosen) |
|---|---|---|
| Where it runs | Vercel + Supabase cloud; browser calls a local bridge | Next.js on `127.0.0.1:3000`, SQLite file on disk |
| Cost | Free tiers today; Supabase Pro ~$25/mo, Vercel Pro ~$20/mo if limits are hit; vendor can change terms | Free forever, all open source |
| Privacy | Tasks, resume, Google tokens on third-party servers | Nothing leaves the laptop except Claude and Google API calls |
| Security surface | Public website needs hardened auth | Bound to localhost only |
| Downsides | Supabase pauses after ~7 idle days; two accounts | Owner backs up one file; other devices would need a later move to A |

Rejected: local app + cloud DB (A's privacy cost without A's any-device benefit).

**Owner chose B** because they only use this laptop and want no possible future cost. Drizzle ORM keeps a later SQLite → Postgres move cheap.

Consequence: the "local bridge" from the original spec is no longer a separate service. It becomes a server-side module inside the Next.js app that spawns the `claude` CLI. Bearer tokens, CORS and tunnels are dropped because there is no remote caller.

## 5. Tech stack (decided)

| Concern | Choice | Why |
|---|---|---|
| App | Next.js (App Router), TypeScript, React | Owner's spec |
| Styling | Tailwind CSS v4, theme tokens as CSS variables in `globals.css` | Owner's spec; easy restyle |
| Components | shadcn/ui (copied into repo, Radix underneath) | Free, owned code, accessible |
| DB | SQLite via `better-sqlite3` + Drizzle ORM + drizzle-kit migrations | Single file, zero setup |
| Validation | zod | Validates Claude output and form input |
| Claude | `claude` CLI spawned via `child_process.spawn`, `-p` with `--output-format stream-json` | Uses Team subscription |
| SQL sandbox | `@duckdb/duckdb-wasm`, served from the app (no CDN) | In-browser, free |
| Python sandbox | `pyodide`, lazy-loaded only on the Python lab | ~10 MB, load on demand |
| Code editor | CodeMirror 6 | Lighter than Monaco |
| RSS | `rss-parser` (server side) | Optional feeds in Radar |
| Google (Phase 4) | `googleapis` | Official client |
| Tests | Vitest | Unit tests for parser, applier, context builder |

## 6. Architecture

```
Browser (localhost:3000)
   │  pages, server actions, fetch /api/*
   ▼
Next.js server (bound to 127.0.0.1)
   ├─ middleware: Host/Origin check + passcode session
   ├─ server actions ── Drizzle ── data/command-center.db
   ├─ /api/claude/* ── src/server/claude ── spawn `claude -p` (empty cwd, web tools only)
   │                       └─ returns text + suggestions → stored as PENDING, never applied
   └─ /api/suggestions/:id/accept ── src/server/suggestions/apply.ts ── DB write
```

### 6.1 Access control
- Server listens on `127.0.0.1` only (`next start -H 127.0.0.1`).
- Middleware rejects requests whose `Host` is not `localhost:3000` / `127.0.0.1:3000` (blocks DNS-rebinding) and rejects non-GET `/api/*` requests whose `Origin` doesn't match (blocks other websites from calling localhost).
- Single local passcode: hash stored in `.env.local` (created by `npm run setup`), httpOnly SameSite=Strict session cookie, 30-day expiry. Protects against someone else using the unlocked laptop.

### 6.2 Claude runner (`src/server/claude/run.ts`)
Every call spawns `claude` with:
- `-p` with the prompt on stdin, `--output-format stream-json` (streams tokens to the UI over SSE).
- Tools restricted to `WebSearch` and `WebFetch` only. No Bash, Read, Edit, Write, no MCP servers except an opt-in app-owned `mcp.json` (Phase 3).
- `cwd` = an empty app-owned folder (`data/claude-cwd/`), so no project files are reachable.
- Isolated from the owner's global plugins, hooks, CLAUDE.md and output styles (§3). The builder must check `claude --help` on the installed version for the right flags (e.g. `--setting-sources`, `--strict-mcp-config`, `--tools` / `--allowedTools` / `--disallowedTools`) and add a test that a call returns a normal-voice reply.
- System prompt via `--append-system-prompt`: role, the suggestion protocol (§6.4), and the context summary (§6.5).
- Chat continuity: store Claude's `session_id` per thread and pass `--resume`.
- Timeout (default 180 s) and kill on client disconnect.
- **Two modes, never mixed (owner decision).** Web pages, RSS text, emails and docs are all treated as untrusted: they may contain instructions that try to make Claude send private data to an outside URL.
  - **Advice mode** (default): gets the private context (§6.4) and runs with **no tools at all**. Used for chat advice, goal breakdowns, resume drafting, resume import, lab review, and anything that ever includes Google content.
  - **Research mode**: gets WebSearch/WebFetch but **no private context**: only the owner's message and earlier research turns. Used for Radar briefings, lab generation and chat turns where the owner flips the "Research" toggle.
  - Each chat thread keeps two Claude sessions (`advice_session_id`, `research_session_id`), so `--resume` can never carry private context into a research turn. The UI labels research replies and shows the toggle state.
  - Research replies may only propose create-type suggestions (`task.create`, `goal.create`, `plan_item.create`, `radar_item.save`), since they don't see existing record IDs.

Status pill ("Local Claude Connected / Offline"): `/api/claude/status` checks the CLI exists (`claude --version`) and reports the result of the last real call. It does not spend a Claude call per check.

### 6.3 Approval Cards (human-in-the-loop)
- Claude replies with normal prose, then optionally one fenced block tagged `suggestions` holding a JSON array.
- Server parses the block, validates each item with zod against a fixed whitelist of types, stores valid items in `suggestions` with status `pending`, and drops invalid ones (logged, shown as a small "1 suggestion could not be read" note).
- UI renders each pending item as a card: what changes, before → after where relevant, Accept / Dismiss.
- Accept calls `/api/suggestions/:id/accept`; `apply.ts` maps type → one DB transaction, then marks `accepted`. Failure marks `failed` with the error. Dismiss marks `dismissed`.
- No other code path lets Claude output reach the DB.

Whitelisted suggestion types (v1):
| type | effect |
|---|---|
| `task.create` | new task (optionally linked to goal / plan item) |
| `task.update` | change priority, status, scheduled date, estimate |
| `goal.create` | new goal |
| `goal.breakdown` | create several tasks linked to an existing goal |
| `plan_item.create` | new skill / cert / project / achievement |
| `plan_item.update` | change status / target date |
| `resume_bullet.create` | draft bullet, optionally linked to a plan item or lab |
| `radar_item.save` | mark radar item saved and create a learning task |
| `experience.create` | add a job/role to the resume (used by resume import) |

### 6.4 Context injection (`src/server/claude/context.ts`)
Each chat message gets a compact summary (target ≤ 2,000 tokens): today's tasks, active goals with progress, in-progress plan items, the active lab (if open). Includes record IDs so suggestions can reference them. Built fresh per message from the DB.

## 7. Data model (SQLite via Drizzle)

All tables: `id` (text, ULID), `created_at`, `updated_at` (integer epoch ms).

**tasks** — `title`, `notes`, `status` (todo | in_progress | done), `priority` (1 high … 3 low), `scheduled_for` (date, the "today" list), `due_date`, `estimate_min`, `actual_min`, `timer_started_at` (nullable, for start/stop timer), `goal_id` FK?, `plan_item_id` FK?, `source` (manual | ai | radar | lab), `completed_at`.

**goals** — `title`, `description`, `horizon` (short | long), `target_date`, `status` (active | done | dropped), `progress_manual` (0–100, nullable). Progress shown = manual value if set, else done/total of linked tasks.

**plan_items** (Future Planning) — `kind` (skill | certification | project | achievement), `title`, `description`, `status` (planned | in_progress | done), `target_date`, `url`, `goal_id` FK?, `completed_at`.

**resume_profile** (one row) — `full_name`, `headline`, `summary`, `location`, `links` (JSON).
**experiences** — `company`, `role`, `location`, `start_date`, `end_date` (null = current), `sort_order`.
**education** — `institution`, `qualification`, `field`, `start_date`, `end_date`.
**resume_bullets** — `text`, `status` (draft | final), `experience_id` FK? (null = unassigned draft), `plan_item_id` FK?, `lab_id` FK?, `sort_order`.
Certifications and skills on the resume come from `plan_items` with kind certification/skill and status done.

**chat_threads** — `title`, `advice_session_id`, `research_session_id`.
**chat_messages** — `thread_id` FK, `role` (user | assistant), `content`.
**suggestions** — `message_id` FK, `type`, `payload` (JSON), `status` (pending | accepted | dismissed | failed), `error`, `resolved_at`.

**briefings** (Phase 3) — `content_md`, `citations` (JSON array of {title, url}).
**radar_items** (Phase 3) — `briefing_id` FK?, `feed_id` FK?, `title`, `url` (unique), `source_name`, `summary`, `category` (claude_model | claude_code | mcp | cloud_data_tool | other), `published_at`, `status` (new | saved | dismissed).
**rss_feeds** (Phase 3) — `name`, `url`, `enabled`.
**labs** (Phase 3) — `scenario_type` (sql_optimize | etl_debug | architecture | cost_spike | custom), `cloud` (aws | gcp | azure | none), `title`, `brief_md`, `setup_sql` (seeds DuckDB), `runtime` (sql | python | text), `rubric_md`, `solution`, `feedback_md`, `status` (active | submitted | reviewed), `completed_at`.

**google_connection** (Phase 4, max one row) — `email`, `scopes`, `access_token_enc`, `refresh_token_enc`, `expires_at`.
**sync_allowlist** (Phase 4) — `provider` (drive | gmail), `kind` (folder | label | sender), `value`, `display_name`.
**synced_items** (Phase 4) — `provider`, `external_id` (unique per provider), `title`, `excerpt` (capped, e.g. 4 KB), `url`, `modified_at`, `synced_at`.

Tokens encrypted with AES-256-GCM; key in `.env.local`, generated by `npm run setup`. "Disconnect & Purge" revokes the token with Google, then deletes `google_connection`, `sync_allowlist` and `synced_items` rows in one transaction.

## 8. Folder structure

```
command-center/
├─ package.json
├─ .env.example                 # documents every variable
├─ .env.local                   # gitignored: PASSCODE_HASH, SESSION_SECRET, TOKEN_KEY, GOOGLE_*
├─ drizzle.config.ts
├─ drizzle/                     # generated migrations
├─ data/                        # gitignored
│  ├─ command-center.db
│  └─ claude-cwd/               # empty working dir for spawned claude
├─ docs/superpowers/specs/
├─ scripts/
│  ├─ setup.ts                  # generate secrets, set passcode, run migrations
│  └─ backup.ps1                # copy DB with date stamp
└─ src/
   ├─ middleware.ts             # Host/Origin check, passcode session
   ├─ app/
   │  ├─ globals.css            # theme tokens (CSS variables)
   │  ├─ layout.tsx
   │  ├─ login/page.tsx
   │  ├─ (dashboard)/
   │  │  ├─ layout.tsx          # sidebar + header + chat slide-over
   │  │  ├─ page.tsx            # Today: tasks + efficiency + goal snapshot
   │  │  ├─ tasks/  goals/  growth/  radar/  lab/  settings/
   │  └─ api/
   │     ├─ claude/chat/route.ts       # SSE stream
   │     ├─ claude/status/route.ts
   │     ├─ suggestions/[id]/accept/route.ts
   │     ├─ suggestions/[id]/dismiss/route.ts
   │     ├─ radar/refresh/route.ts     # Phase 3
   │     ├─ lab/generate|review/route.ts  # Phase 3
   │     └─ google/connect|callback|sync|purge/route.ts  # Phase 4
   ├─ components/
   │  ├─ ui/                    # shadcn components
   │  ├─ layout/                # Sidebar, Header, StatusPill
   │  ├─ chat/                  # ChatPanel, MessageList, ApprovalCard
   │  └─ tasks/ goals/ growth/ radar/ lab/
   ├─ server/
   │  ├─ db/ (schema.ts, client.ts)
   │  ├─ actions/               # server actions per module (owner's own edits)
   │  ├─ claude/ (run.ts, prompts.ts, protocol.ts, context.ts)
   │  ├─ suggestions/apply.ts
   │  ├─ auth/session.ts
   │  └─ google/ (oauth.ts, sync.ts, crypto.ts)   # Phase 4
   └─ lib/
```

## 9. UI

Theme tokens (in `globals.css`, exposed to Tailwind via `@theme`):

| token | value | use |
|---|---|---|
| `--cc-bg` | `#070D12` | page |
| `--cc-surface` | `rgba(14,28,36,0.55)` | glass panel |
| `--cc-surface-2` | `rgba(22,40,50,0.6)` | inputs, hover, stat tiles |
| `--cc-border` | `rgba(79,195,209,0.22)` | thin cyan line |
| `--cc-border-strong` | `rgba(79,195,209,0.55)` | hover, brackets, checkboxes |
| `--cc-text` | `#D5E3E8` | body (off-white) |
| `--cc-text-muted` | `#7F98A3` | secondary |
| `--cc-accent` | `#4FC3D1` | cyan accent |
| `--cc-success` | `#6FB59A` | done |
| `--cc-warning` | `#D1A866` | due soon |
| `--cc-danger` | `#D27C7C` | overdue / errors |
| `--cc-glow` | `0 0 10px rgba(79,195,209,0.45)` | soft glow |

Soft glow on accents only (big numbers, rings, active nav, focus); text stays off-white; no pure white. Body text contrast ≥ WCAG AA against `--cc-bg`.

Layout:
```
┌──────────┬───────────────────────────────────────┬───────────────┐
│ Sidebar  │ Header: date · ● Local Claude Connected│               │
│ Today    ├───────────────────────────────────────┤  Chat         │
│ Tasks    │ Today's tasks        │ Efficiency     │  slide-over   │
│ Goals    │ [+ quick add]        │ 5/8 done · 62% │  (Ctrl+J)     │
│ Growth   │ ☐ Fix ETL job  45/30m│ est 4h · act 3h│  …messages…   │
│ Radar    │ ☐ Review PR    20m   ├────────────────┤  ┌──────────┐ │
│ Lab      │                      │ Goals snapshot │  │ Approval │ │
│ Settings │                      │ ▓▓▓▓░░ 60%     │  │ Accept ✕ │ │
└──────────┴──────────────────────┴────────────────┴──┴──────────┴─┘
```

Backup: `scripts/backup.ps1` copies `data/command-center.db` with a date stamp to a folder the owner picks (e.g. OneDrive). Run manually or via Task Scheduler.

## 10. Modules

**Tasks** — quick-add (title, optional `~30m` estimate parsing), today list scheduled by `scheduled_for`, status toggle, start/stop timer filling `actual_min`, manual edit of actual. Efficiency view: today's done/total, sum estimate vs. actual, last 7 days completion as small bars.

**Goals** — short/long term, target date, progress bar, linked tasks list, link/unlink tasks.

**Growth (Future Planning)** — four tabs (skills, certifications, projects, achievements). Marking an item done offers "Draft resume bullet" which asks Claude for 2–3 bullets in action-verb + metric + impact form, returned as `resume_bullet.create` Approval Cards.

**Resume** — the owner has an existing resume to bring in.
- Phase 1: Resume page with profile, experiences, education and bullets, all editable by hand; bullets drag-sortable under each role; copy section or whole resume as plain text.
- Phase 2: "Import resume" accepts PDF or DOCX. Text is extracted locally (`pdf-parse`, `mammoth`), then sent to Claude in advice mode (no tools), which returns `experience.create` and `resume_bullet.create` Approval Cards. The owner accepts what's right.
- Resume file export (PDF/DOCX) is out of scope for v1.

**Radar (Phase 3)** — "Refresh Briefing" runs one Claude call with WebSearch/WebFetch, asks for items in the 4 categories from the last 14 days, returns JSON items with URL + summary + short briefing text with citations. Items deduped by URL. RSS feeds fetched server-side and merged. Each item: "Save as learning task" / "Make goal" (direct owner action, no card needed since the owner clicked) and Dismiss.

**Lab (Phase 3)** — choose scenario type + cloud + difficulty → Claude returns JSON (title, brief, setup SQL/Python, task, hints, rubric). SQL labs seed DuckDB-Wasm in the browser; Python labs load Pyodide with pandas; architecture/cost labs are text answers. Owner runs code locally in-browser, submits solution + last result sample → Claude reviews against rubric with senior-engineer feedback and may return `resume_bullet.create` / `plan_item.update` Approval Cards.

**Google (Phase 4, dropped 2026-12-04; see §11)** — Owner decisions at the time: v1 is **sync-only**; what Claude does with the synced items is decided when Phase 4 starts, and any such use must run in advice mode (no tools). Which account (personal Gmail or work Workspace) is undecided; the owner checks with IT before Phase 4 starts, since a Workspace admin may block the app. OAuth client type "Web application", redirect `http://localhost:3000/api/google/callback`, test user = owner's address only, scopes `gmail.readonly` and `drive.readonly` only. Settings page: pick allowed Drive folders, Gmail labels and senders. "Sync now" pulls only allowlisted items (metadata + capped text excerpt). No background sync in v1. Disconnect & Purge as in §7.

## 11. Phases and done-criteria

**Phase 1 — foundation + core modules**
Setup script, passcode login, middleware, schema + migrations, theme + layout shell, Tasks, Goals, Growth and Resume (manual entry; no AI drafting or import yet). Done when: all three modules work end-to-end through the UI, data survives restart, Vitest passes, app refuses requests with a foreign `Host`/`Origin`.

**Phase 2 — Claude + Approval Cards**
Runner with advice/research modes, status pill, chat slide-over with streaming and Research toggle, threads, context injection, suggestion protocol + applier, Growth "Draft resume bullet", resume import. Done when: a chat request like "break goal X into 3 tasks" yields cards; Accept creates exactly those tasks; Dismiss writes nothing; a test proves a malformed or unknown suggestion type is rejected; advice calls run with no tools; research calls carry no private context; spawned Claude cannot use Bash/Edit/Write and ignores global plugins. (Resume import is built but not yet verified against the owner's real resume. See "Future plan" below.)

**Future plan — verify resume import (deferred by the owner, 2026-12-03)**
The import code shipped in Phase 2 (`/api/resume/import`, `ImportResume`, `RESUME_IMPORT_PROMPT`) and its unit tests pass. The owner chose to skip the live check for now. Done when: importing the owner's real resume (PDF or DOCX) produces reviewable `experience.create` / `resume_bullet.create` cards, and accepting one role shows it on the Resume page with its draft bullets and correct dates.

**Phase 3 — Radar + Lab**
Done when: Refresh Briefing produces cited items that can become tasks; a generated SQL lab runs in DuckDB-Wasm offline; a submitted lab returns feedback and an Approval Card.

**Phase 4 — Google read-only (dropped by the owner, 2026-12-04)**
Not built. The owner's IT does not allow any app to connect to the work Gmail, and allows work email to go only to the company's Gemini. The owner chose not to sync a personal account instead. Work email reaches Command Center only through the paste-only "From email" flow (`2026-12-04-email-to-task-design.md`), and tasks with source `email` are never sent to Claude. Every other mention of Phase 4 in this spec (the `googleapis` dependency, the Google tables, routes and folders, `TOKEN_KEY`/`GOOGLE_*` env vars, OAuth notes) describes something that was never built.
Original done-criteria, kept for reference: only the two read-only scopes are requested; sync pulls only allowlisted items; Claude calls with Google content run with no tools; Purge leaves no Google rows and revokes the token.

## 12. Left to the builder

- Exact `claude` CLI flags for tool restriction and settings isolation (verify against installed version).
- Component-level layout details within the sketch above.
- Chart implementation for the efficiency view (CSS bars are enough).
- Prompt wording, as long as the protocol in §6.3 holds.
- Whether `npm run setup` also creates a Windows startup shortcut (nice-to-have).

Calls made by the designer (owner may override):
- Pyodide is self-hosted from the app like DuckDB-Wasm (no CDN), so labs work offline.
- `labs` also gets `difficulty` (easy | medium | hard) and `hints_md` columns.
- All "today" and date logic uses the `Asia/Kuala_Lumpur` timezone; dates stored as `YYYY-MM-DD` text, timestamps as epoch ms.
