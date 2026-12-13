# Projects and code library: design

Date: 2026-12-08. Status: approved by the owner.

## Why

The owner builds projects for clients and for themself, for example Indkom: a ThingsBoard dashboard fed by Wisp MIMOS devices and current sensors that reports OEE, uptime and downtime. Today nothing records what each project taught them. They want a working record they come back to in three ways:

1. **Reference.** A new job looks like an old one. They open the old project and see the stack, what went wrong and how they fixed it.
2. **Templates.** They reuse code often, for example a Python script that reads device data and writes daily, weekly and monthly Excel files. They want to find that code by what it does, not by remembering which project it came from.
3. **Proof.** What a project achieved should feed their resume experience and show their achievements.

## Goals

- A Projects area: each project holds what they learned, problems and how they solved them, outcomes, the skills and tools used, links, and the code used.
- A shared code library. A snippet stands alone, has tags and a "How to adapt" note, links to any number of projects, and is found by search.
- Tool pages: every project and snippet that used a tool (for example ThingsBoard), with the years used.
- Search across projects, including problems and fixes.
- Start a new project from a past one.
- Export a project as a Markdown case study.
- An outcome becomes a draft resume bullet, linked to the project.
- Tasks can belong to a project.
- A "Hide from Claude" switch on every project and snippet.
- Claude can see a short index of visible projects, answer questions about one project when asked, and suggest entries and resume bullets as Approval Cards.
- Screenshots on a project (last phase).

## Non-goals

- Multi-user use, sharing or a public portfolio site.
- Syncing with GitHub or any repo host. Running code (Lab does that).
- Version history for snippets.
- Encryption. Hiding controls what reaches Claude; the data stays in the local SQLite file.

## Anti-goals (failure even if it works)

- **NDA content reaching Claude.** A hidden project or snippet, or a snippet linked to a hidden project, must never appear in Claude's context, in an "Ask Claude" message, or in a Claude-made suggestion. This is enforced in one shared rule and covered by tests.
- **Losing the owner's existing Growth projects** in the move.
- **Code buried behind clicks.** Copying a snippet is one click from the library and from the project.

## Constraints

- Hard rules from CLAUDE.md stand. Claude output never writes to the DB; only Accept on an Approval Card does. Email-sourced tasks stay out of every Claude context.
- No new npm packages without the owner's approval. The editor today highlights SQL and Python only (`@codemirror/lang-sql`, `@codemirror/lang-python`). Other languages are shown as plain monospaced text unless the owner approves more language packages.
- The soft glass design system: `HudPanel`, `PillNav`, `hud-strip`, the sidebar's `NAV_GROUPS`.
- Pages are dynamic server components; writes go through server actions with `requireSession()` and zod input schemas, like `src/server/growth/actions.ts`. Services take a `Db` and are unit-tested with Vitest against `createDb(":memory:")`.
- Links accept only http(s), reusing `httpUrl` from `src/server/growth/schemas.ts`.
- Port 3000 is the owner's `next start` server running from this folder. Never run `npm run build` here without asking.

## Approaches considered

**Where Projects lives.** Picked: **A**.
- **A (picked).** A new Projects area with its own tables. Growth's existing "project" items move into it once, and Growth drops its Project tab. One home for projects, and Growth stays about skills, certifications and achievements.
- B. Add the new fields to Growth's `plan_items`. This needs the fewest tables, but skills and certifications would carry fields they never use. Lists of problems and snippets don't fit one item.
- C. A new area and keep Growth's Project tab. Nothing moves, but there would be two things called "project".

**How Claude reads projects.** Picked: **A**.
- **A (picked).** A short index line per visible project in the existing context (capped at 8,000 characters today), plus an "Ask Claude about this" button that sends that project's or snippet's full visible content as the chat message. No new access path.
- B. Give the chat a database lookup tool. This adds power, but also a new path into the owner's data, and the CLI runs advice mode with `--tools ""` today.

**Where code lives.** Picked: **a shared library**. The owner reuses code often and would search by what the code does. The alternative, code stored inside each project, was simpler but needs them to remember the source project.

## Data model

New tables (Drizzle, `src/server/db/schema.ts`, one generated migration):

- `projects`: `id`, `name` (required), `summary` (one line), `context` (client or setting, free text), `status` (`planned` | `in_progress` | `done`, shown as Planned / Current / Done), `start_date`, `end_date`, `target_date` (all `YYYY-MM-DD`, optional), `goal_id` (FK goals, set null), `hidden_from_claude` (boolean, default false), timestamps.
- `project_entries`: `id`, `project_id` (FK, cascade), `kind` (`learning` | `problem` | `outcome`), `text` (required), `solution` (problems only), `sort_order`, timestamps.
- `project_links`: `id`, `project_id` (FK, cascade), `label`, `url` (http(s)), `sort_order`.
- `snippets`: `id`, `title` (required), `language` (free text, for example `python`, `sql`, `bash`), `code` (required), `adapt_notes`, `hidden_from_claude` (default false), timestamps.
- `project_snippets`: `project_id`, `snippet_id` (composite key, both cascade).
- `tags`: `id`, `name` (display form), `key` (lower-cased, trimmed, unique). One tag list is shared by projects and snippets, so "Python" and "python" are one tag.
- `project_tags`, `snippet_tags`: link tables, cascade both sides.
- New nullable FK columns: `resume_bullets.project_id` and `tasks.project_id` (both set null on delete).

### Moving Growth projects

The same migration moves every `plan_items` row with `kind = 'project'`:

- It becomes a `projects` row **with the same id**: title → name, description → summary, status as is, target_date as is, goal_id as is. `end_date` is the `completed_at` date when done.
- `url` becomes a `project_links` row labelled "Link".
- `tasks.plan_item_id` and `resume_bullets.plan_item_id` pointing at a moved row are copied to `project_id` and cleared.
- The moved `plan_items` rows are deleted.

`PLAN_KINDS` loses `project`. Growth drops the Project tab and the sidebar drops its Projects sub-item. Pending Approval Cards are rewritten so they still apply after the move (Claude's call):
- `plan_item.update` on a moved id → marked failed with the error "Moved to Projects".
- `task.create` or `resume_bullet.create` whose `planItemId` is a moved id → `planItemId` replaced by `projectId` in the JSON payload.
- `plan_item.create` with kind project → fails validation on accept and is marked failed (existing behaviour).

A test seeds plan items of every kind, tasks, bullets and pending suggestions, runs the migration and checks that nothing is lost and every reference moves.

## The single "visible to Claude" rule

One function in the projects service decides visibility, and everything Claude-facing uses it:

- A project is visible when `hidden_from_claude` is false.
- A snippet is visible when its own flag is false **and** every project it is linked to is visible.
- Hiding is sticky for snippets (Claude's call): linking a snippet to a hidden project, or hiding a project, also sets the snippet's own flag. So it stays hidden after it is unlinked or the project is deleted. Only the owner turns it back on.
- "Start a project like this" copies `hidden_from_claude` from the source project (Claude's call).
- **Hiding applies from then on; earlier chats are listed (owner's decision).** Every time an Ask button or helper sends a project's or snippet's content, a row goes into a new `claude_shares` table (`thread_id` FK chat_threads cascade, `project_id` or `snippet_id`, `created_at`). When the owner hides a project or snippet that has shares, the switch shows a note listing those chats, each with a link to open it and the existing delete. Pending Approval Cards for the project are refused on accept. The note also says that the short index line (name, tags, problem titles) may sit in any chat from before hiding, because those are not tracked one by one (Claude's call).
- **Linked records inherit hiding (owner's decision).** A task or resume bullet whose `project_id` is a hidden project is treated like an email-sourced task: it is left out of `buildContext`, out of resume text sent to Claude, and out of Approval Card descriptions (`src/server/chat/describe.ts`). Tests cover each.

Users of the rule: the context builder, the "Ask Claude" buttons (hidden and disabled with a tooltip "Hidden from Claude" when not visible), and `acceptSuggestion` for project suggestions (refuses a hidden target). Tests cover each path, including a visible snippet that becomes hidden when one of its projects is hidden.

## Pages and navigation

Sidebar, Workspace group: **Projects** with sub-items Current (default), Done, Planned and Code library. The open-project count shows as a badge, like Lab's.

- **`/projects`**: page strip with the title, `New project`, and `PillNav` tabs Current / Done / Planned. A search box (`?q=`) matches project name, summary, context, tags, entries (learnings, problems, solutions, outcomes) and linked snippet titles. A result card shows the name, status, years, tags and, when the match is inside a problem or fix, that problem line. Tag chips filter (`?tag=`).
- **`/projects/[id]`**: the project.
  - Header strip: name, status, dates, context, tags (editable), links, the Hide from Claude switch, and actions: Ask Claude, Start a project like this, Export.
  - Sections as `HudPanel`s, in this order: **Problems → Fixes**, **What I learned**, **Outcomes** (each outcome has "Add to resume"), **Code used** (linked snippets with Copy; "Link a snippet" picker; "New snippet" creates and links), **Tasks** (linked tasks, plus "Add task" scheduled nowhere), **Screenshots** (phase 4).
  - Entries add, edit, delete and reorder inline. Problems ask for the problem and the fix.
- **`/projects/code`**: the library. Search (`?q=` over title, tags, adapt notes and code text) and a language filter. Each card shows the title, language, tags, "How to adapt", "Used in" project links and Copy. A card opens `/projects/code/[id]` for editing in the existing `CodeEditor` (SQL and Python highlighted; other languages as plain text).
- **`/projects/tags/[key]`**: tool page: the tag name, "Used 2023–2025 in 4 projects", the project cards and the snippet cards.
- **Start a project like this**: a dialog asks for the new name. It creates a Planned project with the same context and tags, linked to the same snippets. It does not copy learnings, problems, outcomes, links or tasks.
- **Export**: a dialog previews Markdown: title, summary, context, dates, stack (tags), problems and fixes, what I learned, outcomes, links, and snippet titles. "Include code" is off by default; it adds the snippets' code. Buttons: Copy and Download `.md`. Export ignores the Hide from Claude switch; it is the owner's own copy.
- **Resume**: "Add to resume" on an outcome opens a picker of experiences and creates a **draft** bullet with `project_id` and `experience_id` set. Resume's `BulletList` gains a small "from <project name>" label on such bullets (it shows no source for any bullet today).
- **Tasks**: the task edit dialog gains a Project picker next to Goal. Task rows show the project name like they show the goal.

## Claude

- **Context index** (`src/server/claude/context.ts`): a `PROJECTS` section with one line per visible project, newest activity first: `[id] name (status, years): tags; problems: first few problem texts, cut short`. The section has its own share of the 8,000-character cap (about 1,500 characters) so it cannot push out tasks and goals. Snippets are not listed in the index.
- **Ask Claude about this**: on a visible project, it sends the project's visible content (no hidden snippets; snippet code cut to a fixed length) with a question box prefilled "What should I reuse from this for a new project?". On a visible snippet, it sends the title, language, adapt notes and the code, cut to a fixed length.
- **Approval Cards**: a new suggestion type `project_entry.create` (`projectId`, `kind`, `text`, `solution`). `resume_bullet.create` gains an optional `projectId`. `acceptSuggestion` validates both and refuses a hidden project. Helpers on the project page (Claude's call on what they send):
- **Draft outcomes**: sends this project's learnings and problems and fixes and asks for `project_entry.create` outcome cards.
- **Find similar past problems**: sends this project's problems plus the problems and fixes of every other visible project, cut to fit the chat route's 40,000-character limit, newest first.

## Screenshots (last phase)

- Files are stored under `data/uploads/projects/<projectId>/<ulid>.<ext>`. `data/` is already gitignored.
- Accepted types are PNG, JPEG and WebP, checked by magic bytes, up to 5 MB each, with an optional caption.
- They are served only by an authenticated route handler. Deleting a project deletes its files.
- Screenshots are never sent to Claude, and Export does not include them.

## Phases

Each phase is one branch and one PR **to main**. The next phase starts from main after the previous one merges, so no PR is stacked on another.

Each merged phase goes live on the owner's server, so no phase may drop something that works today (Claude's call):

1. **Projects core**: every table and column in one migration, including `snippets` and the `project_id` columns, plus the Growth move. `/projects` list, search and tabs; project page with entries, links, tags and the hide switch; tool pages; start-from (context, tags, hide flag); export; sidebar. To replace what Growth projects had: task rows and the task dialog show and set the project; the context lists in-progress visible projects; outcomes get "Add to resume".
2. **Code library**: snippets UI, linking, library search, copy, editor page; start-from also copies snippet links; project search also matches snippet titles.
3. **Claude**: the full context index, the Ask buttons, Approval Card types and helpers, Resume's "from project" label.
4. **Screenshots**.

## Decisions by Claude (owner to check)

- Status uses the existing three states, shown as Planned / Current / Done, so moved Growth items keep their status.
- Learnings, problems and outcomes share one entries table with a `kind`.
- Hiding a project hides its linked snippets too.
- Export excludes code unless "Include code" is ticked, because of NDAs.
- Moved items keep their ids, so links from tasks and resume bullets can be remapped exactly.
- Problems and fixes come first on the project page, because reference before a similar job is the main use.

## Left to the builder

- Component breakdown, file names under `src/components/projects/`, and service function names.
- Exact search implementation: SQL `LIKE` over joined text is enough at this size.
- The truncation lengths for Ask Claude and the index.
- Empty states and copy.
