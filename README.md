# Command Center

A personal, local-only dashboard for daily work, goals, skill growth and resume building. It runs on this laptop at `http://localhost:3000` and keeps all data in one SQLite file. Nothing is hosted and nothing costs money.

Design: [docs/superpowers/specs/2026-12-02-command-center-design.md](docs/superpowers/specs/2026-12-02-command-center-design.md)

## What works now (Phases 1–2)

- **Today**: quick-add tasks (end with `~30m`, `~1.5h` or `~1h30m` to set an estimate), start/stop timer, daily efficiency and a 7-day chart, goals snapshot.
- **Tasks**: backlog with status filters, edit dialog, schedule-for-today.
- **Goals**: short- and long-term goals, linked tasks, automatic or manual progress.
- **Growth**: skills, certifications, projects and achievements. A done item has **Draft resume bullet**, which asks Claude for 2–3 bullets.
- **Resume**: profile, roles with sortable bullets, education, done certifications and skills pulled from Growth, copy as plain text. **Import resume** reads a PDF or DOCX (up to 5 MB, text-based, not scanned) on this laptop and asks Claude to turn it into role and bullet cards.
- **Chat** (`Chat` button or `Ctrl+J`): talks to your local `claude` CLI. The header pill shows *Local Claude Connected* or *Offline*.

Phases 3–4 (Tech Radar, practice lab, read-only Google) are described in the design doc.

### How the chat keeps your data safe

- **Claude never changes your data.** When it suggests a change (new tasks, a goal breakdown, a resume bullet), it appears as an **Approval Card**. Nothing is written until you click **Accept**. **Dismiss** writes nothing.
- **Advice mode** (default) sees a short summary of today's tasks, active goals and in-progress Growth items, but has **no tools**: no web, no files, no commands.
- **Research mode** (tick *Research*) can search and read the web, but sees **none** of your data, and can only suggest new items. Replies are labelled *Research*.
- Each call runs from an empty folder (`data/claude-cwd/`) with your global Claude Code plugins, hooks and settings switched off.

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
