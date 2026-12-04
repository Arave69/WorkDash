# HUD Restyle — Design

Date: 2026-12-04. Status: draft for owner approval.
Parent spec: `docs/superpowers/specs/2026-12-02-command-center-design.md` (§2 anti-goals, §9 UI).
Visual reference: `docs/design/hud-mockup.html` (approved by the owner on 2026-12-04; sample data only) and `docs/design/dashboard-reference.png` (look only).

## 1. Intent

The owner wants the Command Center to look like a futuristic, glassy control-room dashboard with cool animations, so the tool feels interesting to open every day. Function and data stay the same. This is a visual restyle plus a rebuilt Today page.

## 2. Goals, non-goals, anti-goals

Goals
- One HUD look across the whole app: dark teal glass panels, thin cyan lines, corner brackets, mono uppercase titles.
- Today becomes a HUD grid of rings, bars and stat tiles. Every number comes from real data the app already stores.
- Animations on load and on live elements, all switched off under `prefers-reduced-motion: reduce`.

Non-goals
- No new features, routes, DB tables, columns or migrations.
- No relayout of Tasks, Goals, Growth, Radar, Lab, Resume, Login. They get the new panel style, colours and fonts only.
- No light theme.
- No "Specto+" branding, no eye logo, nothing copied from the reference beyond the general look.

Anti-goals (failure even if it "works")
- Decorative gauges or numbers not backed by real data.
- Body text that glows, or text contrast below WCAG AA.
- Any runtime request to Google Fonts or another CDN (app must work offline).
- Motion that keeps running when the OS asks for reduced motion.
- A new npm dependency for animation or charts.

## 3. Constraints

- Next.js 16 App Router, React 19, Tailwind v4 (`@theme inline` in `src/app/globals.css`), shadcn ui, lucide-react. Read `node_modules/next/dist/docs/` before using a Next API (see `AGENTS.md`).
- Fonts via `next/font/google` only (self-hosted at build time).
- Theme stays token-driven: components use utilities (`bg-surface`, `text-brand`, …), never raw hex.
- Hard rules from `CLAUDE.md` are unchanged (Claude output never writes to the DB, etc.).

## 4. Approaches

- **A — Theme tokens + shared HUD panel (picked, part 1).** Change tokens in `globals.css`, add Share Tech Mono, add one `.hud-panel` style (glass, brackets, title bar). Every page changes at once at low cost.
- **C — Rebuild Today as a HUD grid (picked, part 2).** New widgets for Today only, fed by existing services.
- **B — Restyle every page into a bespoke HUD layout (rejected).** Large diff across ~25 components for little gain; risks breaking forms and flows that already pass tests.

Owner chose A + C on 2026-12-04, with glassmorphism and animations.

## 5. Visual system (decided)

### 5.1 Tokens (`globals.css`, replace current values)

| token | value | use |
|---|---|---|
| `--cc-bg` | `#070D12` | page |
| `--cc-surface` | `rgba(14,28,36,0.55)` | glass panel |
| `--cc-surface-2` | `rgba(22,40,50,0.6)` | inputs, hover, stat tiles |
| `--cc-border` | `rgba(79,195,209,0.22)` | thin cyan line |
| `--cc-border-strong` (new) | `rgba(79,195,209,0.55)` | hover, brackets, checkboxes |
| `--cc-text` | `#D5E3E8` | body (off-white) |
| `--cc-text-muted` | `#7F98A3` | secondary |
| `--cc-accent` | `#4FC3D1` | cyan accent |
| `--cc-success` | `#6FB59A` | done |
| `--cc-warning` | `#D1A866` | due soon |
| `--cc-danger` | `#D27C7C` | overdue / errors |
| `--cc-glow` (new) | `0 0 10px rgba(79,195,209,0.45)` | soft glow |

`--radius` becomes `0.125rem` (near-square corners). Map `--cc-border-strong` to a Tailwind colour (`border-border-strong`). Glass (translucent) is only for page-level surfaces: HUD panels, sidebar, header, cards. Anything that overlays other content must be opaque `#0C1820` so text stays readable: shadcn `--popover`, dialog content (incl. `TaskEditDialog`, `EntryDialog`), dropdown menu, select content, and the chat slide-over. Add a token `--cc-overlay: #0C1820` and audit every overlay component; this audit is in scope. `backdrop-filter` makes a panel the containing block for `position: fixed` children, so nothing fixed may live inside a HudPanel (shadcn overlays portal out, which is fine).

Page background: `--cc-bg` plus two faint radial teal light blobs and a 32px grid of `rgba(79,195,209,0.04)` lines, fixed to the viewport (see mockup `body`).

### 5.2 Glow rule (replaces spec §9 "no glow")

Soft glow (`--cc-glow`, as `text-shadow` or `box-shadow`/`drop-shadow`) only on: big numbers, ring arcs, the active nav item, the brand label, the status dot, and keyboard focus rings. Body text, table text and form text never glow. Update parent spec §2 anti-goal and §9 to say "soft glow on accents only; text stays off-white; no pure white".

### 5.3 Fonts

- Add `Share_Tech_Mono` (weight 400) via `next/font/google` in `src/app/layout.tsx` as `--font-hud`; expose as Tailwind `font-hud`.
- Use `font-hud` + uppercase + letter-spacing `0.14em` for: panel titles, page h1s, nav links, header date/status, big numbers, chips.
- Body, forms, task titles, markdown: stay Geist Sans. Code stays Geist Mono.

### 5.4 HUD panel

One shared component `src/components/ui/hud-panel.tsx` exporting `HudPanel` (section with `aria-labelledby`), with props `title`, optional `tag` (small chip text), optional `action` (e.g. a link), `className`, `children`. Visual:
- `bg-surface`, `border border-border`, `backdrop-filter: blur(14px) saturate(140%)`, padding 14px 16px, hover border `border-strong` (250ms).
- 12px cyan corner brackets at top-left and bottom-right via `::before`/`::after` (CSS class `.hud-panel` in `globals.css`).
- Title: h2, `font-hud`, uppercase, 12px, accent colour, 3px left accent bar.
- Boot animation (below), with stagger set by a `--i` CSS variable (`style={{ "--i": n }}`), delay `calc(var(--i) * 80ms)`.

Existing hand-rolled panels (`rounded-lg border border-border bg-surface p-4` in the files listed in §7) switch to `HudPanel` where they are a titled section, or to the `.hud-panel` class where the markup is a list row or form card. The shadcn `Card` gets the same look via its classes.

### 5.5 Shell

- Sidebar: brand label "COMMAND//CTR" (placeholder name, `font-hud`, accent, glow). Nav links `font-hud` uppercase. Active link: accent text, 2px left accent border, left-to-right accent gradient wash, glow. Keep `aria-current`, keep mobile horizontal scroll.
- Header: date and status in `font-hud` uppercase muted; a 1px scan bar between them with a moving highlight (`sweep`); status dot pings when connected (`ping`). Keep existing StatusPill polling and text.
- Chat panel: same glass surface and border; no layout change.

### 5.6 Animations (CSS only, in `globals.css`)

| name | what | where |
|---|---|---|
| `boot` | fade + rise 10px, 600ms, staggered | every HudPanel on mount |
| `draw` | ring arc `stroke-dashoffset` from full to value, 1.2s | core ring, goal rings |
| `grow` | bar `scaleY` 0→1, 600ms, staggered | 7-day bars |
| `spin` | slow rotation (24s / 40s reverse) | two decorative rings around the core ring |
| `sweep` | highlight crosses a line | header scan bar, core ring conic sweep |
| `ping` | expanding ring on a dot | status dot when connected |
| count-up | number eases 0→value, 1.2s, easeOutCubic | big numbers (client hook `useCountUp`) |

Reduced motion: a global `@media (prefers-reduced-motion: reduce)` rule sets animation duration to 1ms and iteration to 1 (as in the mockup); `useCountUp` returns the final value immediately when `matchMedia('(prefers-reduced-motion: reduce)')` matches. Hover/focus transitions stay 150–300ms.

## 6. Today page (approach C)

Layout (desktop ≥ 1100px), three columns `minmax(0,1fr) minmax(0,1.25fr) minmax(0,1fr)`:

```
┌──────────────┬────────────────────┬──────────────┐
│ EFFICIENCY   │   CORE RING        │ GOALS        │
│ 62%  ▂▄▆█▅▃▇ │   62% DAY COMPLETE │ ◔ ◑ ◕        │
├──────────────┴────────────────────┼──────────────┤
│ TODAY'S TASKS  [+ quick add]      │ RADAR        │
│ ☐ Fix ETL job       45/30m        │ 12 NEW       │
├──────────────┬────────────────────┤ headlines…   │
│ LAB          │ GROWTH · RESUME    │              │
└──────────────┴────────────────────┴──────────────┘
```

Breakpoints are container-based, not viewport-based, because the sidebar and the chat panel take width: the Today wrapper is an `@container`; three columns at container width ≥ 64rem (Tailwind `@5xl:`), two columns at ≥ 36rem (`@xl:`, order core, efficiency+goals, tasks, radar, lab+growth), one column below. No horizontal scroll at 375px viewport.

Page heading: a visible h1 "Today" (`font-hud`, uppercase) with the KL date sits above the grid. The tasks panel title is "Today's tasks".

Widgets and their data (all read server-side in `src/app/(dashboard)/page.tsx`; no new routes):

| widget | data source | shows |
|---|---|---|
| Core ring | `dailyStats(db, today)` | `completionPct` arc, "N% DAY COMPLETE", "done/total tasks"; decorative spin rings + sweep. No status line here: Local Claude status stays only in the Header (one `StatusPill`, one poller) |
| Efficiency | `dailyStats`, `completionHistory(db, today)` | big done/total, est vs actual (`fmtMin`, warning colour when over), 7 bars |
| Goals | `listGoals(db,{status:"active"}).slice(0,3)` | mini SVG ring per goal with `progress`, title, target date with `dueClass`; link "All goals" |
| Today's tasks | `listTasksForDay`, `linkOptions` | existing `QuickAdd` + `TaskList` inside a HudPanel (behaviour unchanged) |
| Radar | `listRadar(db,{status:"new"})`, `latestBriefing(db)` | total count of `new` items (uncapped), last briefing time, top 3 new titles linking to their URL (`target="_blank" rel="noopener noreferrer"`, same as the Radar page); link to /radar |
| Lab | `listLabs(db)` | counts by status: Active, Submitted, Reviewed; link to /lab |
| Growth · Resume | `listPlanItems(db)`, resume bullets | In progress (plan items `in_progress`), Certs done (`kind=certification`, `status=done`), Bullets (count of all resume bullets, any `experienceId` including null, draft and final) |

Empty states: each widget shows a short muted line (e.g. "No active goals yet.") instead of zero-filled rings. The core ring with 0 tasks shows "0% · no tasks yet".

Accessibility: rings are `role="progressbar"` with `aria-valuenow/min/max` and `aria-label`, like the current bars; decorative SVG rings `aria-hidden`. Bars keep their `sr-only` "N of M done" text. All links and buttons keep visible focus rings (accent + glow).

## 7. Files expected to change

- `src/app/globals.css` — tokens, panel class, keyframes, reduced-motion rule, background.
- `src/app/layout.tsx` — Share Tech Mono.
- `src/components/ui/hud-panel.tsx` (new), `src/components/ui/card.tsx`.
- New Today widgets under `src/components/today/` (ring, efficiency, goals, radar, lab, growth stats) and `src/lib/useCountUp.ts`.
- `src/app/(dashboard)/page.tsx` — new grid. `EfficiencyCard` and `GoalSnapshot` are deleted once Today no longer uses them (no tests reference them).
- Shell: `Sidebar.tsx`, `Header.tsx`, `StatusPill.tsx`, chat panel surface.
- Panel swap: `error.tsx`, `lab/[id]/page.tsx`, `radar/page.tsx`, `login/page.tsx`, `GoalCard`, `GoalSnapshot` (replaced on Today; keep or delete if unused), `PlanItemCard`, `LabForm`, `LabReview`, `FeedManager`, `RadarItemRow`, `EducationSection`, `ExperienceSection`, `ProfileForm`, `EfficiencyCard` (replaced on Today; delete if unused).
- Page h1s on every page: `font-hud` uppercase.
- Parent spec §2 and §9: glow rule and new token table.
- `docs/design/hud-mockup.html` committed as the visual reference. It keeps its Google Fonts link: it is a static doc file never served by the app, so the offline anti-goal does not apply to it.

## 8. Testing

- Unit tests (Vitest, `src/**/*.test.ts`) for pure logic only: ring geometry (value → dashoffset, clamped 0–100) and the Today stat derivations (lab counts, growth counts) if extracted as functions.
- Existing suite, `tsc`, `lint`, `build` must stay green.
- Browser check on the dev server: Today at 1440, 1024, 768 and 375 widths; one page each of Tasks, Goals, Radar, Lab, Resume; reduced-motion emulation; no requests to fonts.googleapis.com or any other off-origin host; text contrast spot check.

## 9. Left to the builder

- Exact SVG sizes, stroke widths and spacing, within the mockup's look.
- Whether a panel uses `HudPanel` or the `.hud-panel` class.
- Splitting widgets into files; naming of internal helpers.
- How the resume bullet count is read (a small count helper in `src/server/resume/service.ts` is fine).
