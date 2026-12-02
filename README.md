# Command Center

A personal, local-only dashboard for daily work, goals, skill growth and resume building. It runs on this laptop at `http://localhost:3000` and keeps all data in one SQLite file. Nothing is hosted and nothing costs money.

Design: [docs/superpowers/specs/2026-12-02-command-center-design.md](docs/superpowers/specs/2026-12-02-command-center-design.md)

## What works now (Phase 1)

- **Today**: quick-add tasks (end with `~30m`, `~1.5h` or `~1h30m` to set an estimate), start/stop timer, daily efficiency and a 7-day chart, goals snapshot.
- **Tasks**: backlog with status filters, edit dialog, schedule-for-today.
- **Goals**: short- and long-term goals, linked tasks, automatic or manual progress.
- **Growth**: skills, certifications, projects and achievements.
- **Resume**: profile, roles with sortable bullets, education, done certifications and skills pulled from Growth, copy as plain text.

Phases 2–4 (Claude chat with Approval Cards, Tech Radar, practice lab, read-only Google) are described in the design doc.

## Prerequisites

- Windows 11 with Node.js 24 and npm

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

## Backups

```powershell
.\scripts\backup.ps1 -Destination "$env:OneDrive\Backups\command-center"
```

Copies a consistent snapshot of the database with a date stamp. Safe to run while the app is open. Schedule it with Windows Task Scheduler if you want it automatic.

## Never committed

`data/` (your database) and `.env*.local` (passcode hash, secrets) are gitignored. Keep them out of the repo.

## Restyling

All colours live at the top of `src/app/globals.css` under **THEME** as `--cc-*` variables. Change them there and every page follows.
