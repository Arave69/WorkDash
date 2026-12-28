# Command Center

A personal, local-only dashboard for daily work, goals, skill growth and resume building. It runs on this laptop at `http://localhost:3000` and keeps all data in one SQLite file. Nothing is hosted and nothing costs money.

Design: [docs/superpowers/specs/2026-12-02-command-center-design.md](docs/superpowers/specs/2026-12-02-command-center-design.md)

## What works now

- **Today**: quick-add tasks (end with `~30m`, `~1.5h` or `~1h30m` to set an estimate), see how much of the day's plan is done, a 7-day chart and a goals snapshot. A task that lasts several days stays on Today ("Day 3 of 5") until it is finished.
- **Morning plan**: until the day is planned, Today opens with what is left from earlier days, what is already on today, what is due soon, and the day's total estimate. **Start my day** closes it; **Plan** opens it again.
- **Wrap up**: a page for the day with the work done and its time, learnings and results, and then short advice worked out on this laptop, without Claude. Today's wrap-up also asks what to do with each unfinished task planned for today or earlier (a task over several days only from its last day). Any earlier day can be wrapped up or corrected later.
- **Log**: a week or month at a time, with hours per project, and a search over task titles, notes and links.
- **Notes**: add a learning or result from a task, from Today or on a day's page. A note without a project stays in the Log and is never sent to Claude. A note on a project becomes a project entry: if the project is visible to Claude, the text (not the link) can be sent when you use **Ask Claude**, **Draft outcomes** (learnings) or **Draft resume bullets** (results) on that project. The chat's own summary does not include notes.
- **Projects**: a project can be marked personal. Deleting a project can keep its learnings and results in the Log. Its tasks stay, and if the project was hidden from Claude, they are no longer hidden.
- **Tasks**: backlog with status filters. Click a task's estimate, time or day to change only that; duration and the full edit form are in the "…" menu.
- **Steps and progress**: split a task into steps as they become clear. The row shows finished steps, or logged time against the estimate when there are no steps.
- **Work log**: one timer runs at a time. Stopping it saves the time to that day, then asks what you finished and what is next. A timer that ran for more than 3 hours or started on another day first asks when you stopped. Time can be added or corrected by hand.
- **"Still working?"**: a reminder appears when a timer reaches the task's estimate, or after an hour without one, and then every hour. On working days there are also reminders to plan the day (from 09:00) and to wrap it up (from 17:30). The latest earlier day with logged time or a finished task is asked about too if it was not wrapped up, on any day and at any hour, inside the app only, while the wrap-up reminder is on. Change the times, switch reminders off, or turn on Windows notifications under **Reminders** on Today.
- **Goals**: short- and long-term goals, linked tasks, automatic or manual progress.
- **Growth**: skills, certifications, projects and achievements. A done item has **Draft resume bullet**, which asks Claude for 2–3 bullets.
- **Resume**: profile, roles with sortable bullets, education, done certifications and skills pulled from Growth, copy as plain text. **Import resume** reads a PDF or DOCX (up to 5 MB, text-based, not scanned) on this laptop and asks Claude to turn it into role and bullet cards.
- **Chat** (`Chat` button or `Ctrl+J`): talks to your local `claude` CLI. The header pill shows *Local Claude Connected* or *Offline*.
- **Radar** and **Lab** (Phase 3): see the sections below.

### How the chat keeps your data safe

- **Claude never changes your data.** When it suggests a change (new tasks, a goal breakdown, a resume bullet), it appears as an **Approval Card**. Nothing is written until you click **Accept**. **Dismiss** writes nothing.
- **Advice mode** (default) sees a short summary: tasks whose start day is today, active goals with their progress, projects not hidden from Claude (name, status, years, some tags and up to three problem titles), in-progress Growth items, and the current lab. Tasks from email and tasks of a hidden project are left out. It has **no tools**: no web, no files, no commands.
- **Research mode** (tick *Research*) can search and read the web, but sees **none** of your data, and can only suggest new items. Replies are labelled *Research*.
- Each call runs from an empty folder (`data/claude-cwd/`) with your global Claude Code plugins, hooks and settings switched off.

## Radar

Open **Radar** for recent news on Claude and its tooling.

- **Refresh Briefing** runs a Claude research call with web search. It can take up to about 5 minutes. It does not use your private data.
- It covers the last 14 days in five categories: Claude models, Claude Code, MCP, cloud/data tools, and other.
- Citations are clickable links.
- Save an item as a learning task (it lands on Today), make it a goal, or dismiss it.
- Optional RSS feeds are managed at the bottom of the Radar page.
- Only one refresh runs at a time.

## Lab

1. Pick a scenario: SQL optimization (runs in DuckDB-Wasm), ETL debugging (Python/pandas in Pyodide), architecture design or cloud cost spike (text answers), or custom.
2. Pick a cloud and a difficulty.
3. Claude generates the lab. This can take a few minutes.
4. **Submit for review** gives senior-engineer feedback and Approval Cards. For example, a resume bullet is proposed only when your solution meets the rubric. Nothing is saved until you click **Accept**.

Lab code runs only in your browser, offline, from files under `public/vendor/`. `npm run vendor` downloads them once; `npm run setup` also runs it. Each Python wheel is checked against its SHA-256 hash.

Lab code is sandboxed: DuckDB has external access switched off, and Python runs in a worker with no fetch, XHR or WebSocket and no off-site connections.

A lab review runs in advice mode, with no tools. Links in advice replies show as plain text, not clickable links.

## Prerequisites

- Windows 11 with Node.js 24 and npm
- Claude Code CLI installed and signed in (`claude`, then `/login`). The chat uses your existing subscription; the app spends no API credits.

## First-time setup

```powershell
npm install
npm run setup
```

`npm run setup` asks you to choose a passcode, writes `.env.local` (passcode hash and session secret) and creates `data/command-center.db`. Run it again any time to change the passcode; doing so also signs out every existing session.

## Daily use

```powershell
npm run build
npm start
```

Then open http://localhost:3000. The server only listens on `127.0.0.1`, so other devices on your network cannot reach it.

For development with hot reload: `npm run dev`. Tests: `npm test`.

If the pill shows *Offline*, hover it for the reason. "OAuth session expired" means run `claude`, then `/login`.

Live check that the spawned Claude has no tools and none of your plugins (makes two real Claude calls):

```powershell
$env:CC_LIVE_CLAUDE = "1"; npx vitest run src/server/claude/live.test.ts; Remove-Item Env:CC_LIVE_CLAUDE
```

## Backups

```powershell
.\scripts\backup.ps1 -Destination "$env:OneDrive\Backups\command-center"
```

Copies a consistent snapshot of the database with a date stamp. Safe to run while the app is open. Schedule it with Windows Task Scheduler if you want it automatic.

## Never committed

`data/` (your database) and `.env*.local` (passcode hash, secrets) are gitignored. Keep them out of the repo.

## Restyling

All colours live at the top of `src/app/globals.css` under **THEME** as `--cc-*` variables. Change them there and every page follows.

Note: `npm run vendor` (also run by `npm run setup`) fetches the lab runtimes (DuckDB-Wasm, Pyodide) once into `public/vendor/`.
