# HUD Restyle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole app a glassy cyan HUD look and rebuild Today as a HUD grid of rings, bars and stat tiles fed by real data.

**Architecture:** Theme lives in `src/app/globals.css` tokens (approach A); one shared `HudPanel` component and `.hud-panel` CSS class give every page the panel look; Today gets new server-rendered widgets under `src/components/today/` (approach C). Animations are CSS keyframes plus one small client count-up hook; no new dependencies.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4 (`@theme inline`), shadcn ui, `next/font/google`, Vitest (node env, `src/**/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-04-hud-restyle-design.md` (visual reference `docs/design/hud-mockup.html`).

## Global Constraints

- Work on branch `restyle-hud`, never on `main`. Never merge or force-push without the owner's consent.
- No new npm dependency. No DB schema change, migration, new route or new API.
- Fonts only via `next/font/google` (self-hosted at build). No runtime request to any off-origin host.
- Components use theme utilities (`bg-surface`, `text-brand`, `border-border-strong`, `font-hud`, …), never raw hex. Raw values live only in `globals.css`.
- Glow (`--cc-glow`) only on: big numbers, ring arcs, active nav item, brand label, status dot, focus rings. Body/table/form text never glows.
- Every animation stops under `prefers-reduced-motion: reduce` (global 1ms rule; `useCountUp` returns the final value).
- Overlays (dialog, dropdown, select, chat slide-over) are opaque `--cc-overlay: #0C1820`. Nothing `position: fixed` inside a `HudPanel`.
- Keep existing ARIA: progressbars keep `role`, `aria-valuenow/min/max`, `aria-label`; `aria-current` on nav; `sr-only` bar text.
- Before using a Next API, read the matching guide in `node_modules/next/dist/docs/` (`AGENTS.md`).
- Never read or print `.env.local`, `data/.test-passcode`, or the owner's DB. Never stop the owner's dev server.
- Hover/focus transitions 150–300ms. No horizontal scroll at 375px viewport.

## Review Focus

1. Day with 0 tasks, or `completionPct` NaN/>100, or goal `progress` outside 0–100: ring shows a clamped value and "no tasks yet", never `NaN` or an overdrawn arc. (Task 2 tests `ringDashOffset` clamping.)
2. Count-up on first paint: server HTML and screen readers get the real number (no hydration mismatch, `aria-valuenow` never animated). (Task 2: `useCountUp` initial state is the target value.)
3. Long titles (goal, radar headline, task) at 375px: truncate inside the panel, grid never overflows. (Task 5 browser check at 375px.)
4. Dialog or dropdown opened over a glass panel: text readable on opaque background. (Task 1 browser check opens Task edit dialog and a Select.)
5. Empty data (no goals, no radar items, no labs, no bullets): each widget shows its muted empty line, not zeroed rings. (Task 4 tests zero counts; Task 5 browser check with empty sections.)

---

### Task 1: Theme foundation

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/card.tsx`
- Modify: `docs/superpowers/specs/2026-12-02-command-center-design.md` (§2 anti-goal line 35, §9 token table and line 234)
- Add to git: `docs/design/hud-mockup.html`, `docs/superpowers/specs/2026-12-04-hud-restyle-design.md`, this plan

**Interfaces:**
- Produces: Tailwind utilities `font-hud`, `border-border-strong`, `bg-overlay`, `shadow-glow`; CSS vars `--cc-glow`, `--cc-overlay`, `--cc-border-strong`; CSS class `.hud-panel` (glass + brackets + boot animation, stagger via inline `--i`); class `.hud-title` (h2 look); keyframes `boot`, `draw`, `grow`, `spin`, `sweep`, `ping`; utility classes `.animate-boot`, `.animate-draw`, `.animate-grow`, `.animate-spin-slow` (24s), `.animate-spin-rev` (40s reverse), `.animate-sweep`, `.animate-ping-dot`.

- [ ] **Step 1: Create branch** — `git checkout -b restyle-hud`.
- [ ] **Step 2: Tokens.** In `globals.css` `:root` set the spec §5.1 values verbatim (`--cc-bg #070D12`, `--cc-surface rgba(14,28,36,0.55)`, `--cc-surface-2 rgba(22,40,50,0.6)`, `--cc-border rgba(79,195,209,0.22)`, `--cc-border-strong rgba(79,195,209,0.55)`, `--cc-text #D5E3E8`, `--cc-text-muted #7F98A3`, `--cc-accent #4FC3D1`, `--cc-success #6FB59A`, `--cc-warning #D1A866`, `--cc-danger #D27C7C`, `--cc-glow 0 0 10px rgba(79,195,209,0.45)`, `--cc-overlay #0C1820`), `--radius: 0.125rem`, `--popover: var(--cc-overlay)`. Map `--color-border-strong`, `--color-overlay`, `--font-hud: var(--font-share-tech-mono)`, `--shadow-glow: var(--cc-glow)` in `@theme inline`. Rewrite the header comment to the soft-glow rule.
- [ ] **Step 3: Background.** `body`: `--cc-bg` plus two radial teal blobs and a 32px grid of `rgba(79,195,209,0.04)` lines, `background-attachment: fixed` (copy from mockup `body`).
- [ ] **Step 4: Panel, title, keyframes, reduced motion.** Add `.hud-panel`, `.hud-title`, keyframes and `.animate-*` classes per spec §5.4/§5.6, copying values from the mockup (`.panel`, `h2`, `@keyframes`). Focus ring: `:focus-visible { outline: 2px solid var(--cc-accent); box-shadow: var(--cc-glow) }`. Add the mockup's global reduced-motion rule verbatim.
- [ ] **Step 5: Font.** In `layout.tsx` add `Share_Tech_Mono({ weight: "400", subsets: ["latin"], variable: "--font-share-tech-mono" })` and its `.variable` on `<html>`.
- [ ] **Step 6: Card.** In `card.tsx` replace `rounded-xl … ring-1 ring-foreground/10` with the `hud-panel` class (keep the slot/spacing classes).
- [ ] **Step 7: Overlays.** Chat slide-over (`src/components/chat/ChatPanel.tsx:123`): `bg-bg` → `bg-overlay`. Confirm dialog, dropdown-menu and select content already use `bg-popover` (now opaque); change nothing else in `ui/`.
- [ ] **Step 8: Parent spec.** §2: replace "Bright white text, neon accents, or glare." with "Pure white text, glowing body text, or glare." §9: replace the token table with spec §5.1's and line 234 with "Soft glow on accents only (big numbers, rings, active nav, focus); text stays off-white; no pure white. Body text contrast ≥ WCAG AA against `--cc-bg`."
- [ ] **Step 9: Verify.** `npx tsc --noEmit`, `npm run lint`, `npm test` → all pass (no test count change). Dev server (preview `command-center`): Tasks page renders with new colours and mono-free body; open Task edit dialog and a Select: backgrounds opaque, text readable; DevTools network shows no request to `fonts.googleapis.com`/`fonts.gstatic.com`.
- [ ] **Step 10: Commit** — `feat(ui): HUD theme tokens, glass panel, fonts, animations` (include spec, plan, mockup).

### Task 2: HudPanel, ring math, count-up

**Files:**
- Create: `src/lib/hud.ts`, `src/lib/hud.test.ts`, `src/lib/useCountUp.ts`, `src/components/ui/hud-panel.tsx`

**Interfaces:**
- Consumes: `.hud-panel`, `.hud-title` (Task 1).
- Produces:
  - `clampPct(n: number): number` — non-finite → 0, else rounded and clamped to 0–100.
  - `ringDashOffset(pct: number, circumference: number): number` — `circumference * (1 - clampPct(pct)/100)`.
  - `easeOutCubic(t: number): number` — `1 - (1 - t) ** 3`, t clamped 0–1.
  - `useCountUp(target: number, ms = 1200): number` (client hook, `"use client"` file) — initial state `target`; on mount, unless `matchMedia("(prefers-reduced-motion: reduce)").matches`, animates 0→target with `requestAnimationFrame` + `easeOutCubic`, cleans up on unmount.
  - `HudPanel({ title, tag?, action?, index?, className?, children }: { title: string; tag?: React.ReactNode; action?: React.ReactNode; index?: number; className?: string; children: React.ReactNode })` — `<section aria-labelledby>` with `hud-panel`, `style={{ "--i": index ?? 0 }}`, header row: `<h2 className="hud-title">` + optional tag chip + optional action on the right. Id via `useId()`.

- [ ] **Step 1: Write failing tests** in `src/lib/hud.test.ts`:

```ts
describe("clampPct", () => {
  it("clamps and rounds", () => {
    expect(clampPct(-5)).toBe(0); expect(clampPct(140)).toBe(100); expect(clampPct(62.4)).toBe(62);
  });
  it("treats NaN and Infinity as 0", () => { expect(clampPct(NaN)).toBe(0); expect(clampPct(Infinity)).toBe(0); });
});
describe("ringDashOffset", () => {
  it("is full circumference at 0% and 0 at 100%", () => {
    expect(ringDashOffset(0, 100)).toBe(100); expect(ringDashOffset(100, 100)).toBe(0);
  });
  it("never overdraws", () => { expect(ringDashOffset(150, 100)).toBe(0); expect(ringDashOffset(NaN, 100)).toBe(100); });
  it("is proportional", () => { expect(ringDashOffset(25, 200)).toBe(150); });
});
describe("easeOutCubic", () => {
  it("maps ends and midpoint", () => {
    expect(easeOutCubic(0)).toBe(0); expect(easeOutCubic(1)).toBe(1); expect(easeOutCubic(0.5)).toBe(0.875);
  });
  it("clamps t", () => { expect(easeOutCubic(2)).toBe(1); expect(easeOutCubic(-1)).toBe(0); });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/hud.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implement** `src/lib/hud.ts`, then `useCountUp.ts` and `hud-panel.tsx` per Interfaces.
- [ ] **Step 4: Run** `npx vitest run src/lib/hud.test.ts` → PASS; `npx tsc --noEmit` → clean.
- [ ] **Step 5: Commit** — `feat(ui): HudPanel, ring math and count-up hook`.

### Task 3: Shell (sidebar, header, status)

**Files:**
- Modify: `src/components/layout/Sidebar.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/StatusPill.tsx`

**Interfaces:**
- Consumes: `font-hud`, `shadow-glow`, `.animate-sweep`, `.animate-ping-dot` (Task 1).

- [ ] **Step 1: Sidebar.** Brand label text "COMMAND//CTR", `font-hud`, `text-brand`, glow (`[text-shadow:var(--cc-glow)]`). Nav links `font-hud uppercase tracking-[0.14em]`. Active: `text-brand border-l-2 border-brand bg-gradient-to-r from-brand/15 to-transparent` + text glow. Inactive keeps transparent left border so text does not shift. Sidebar surface: glass (`bg-surface backdrop-blur-md`). Keep `aria-current`, mobile horizontal scroll, and `NAV` unchanged.
- [ ] **Step 2: Header.** Date `font-hud uppercase tracking-[0.14em] text-xs text-text-muted`. Between the left group and the right group add a decorative `aria-hidden` 1px scan bar (`flex-1 h-px bg-border relative overflow-hidden`, inner highlight `.animate-sweep`), hidden below `md`. Header surface glass.
- [ ] **Step 3: StatusPill.** Text `font-hud uppercase`. Dot gets `.animate-ping-dot` and glow only when `ok`. Polling logic unchanged.
- [ ] **Step 4: Verify.** `npx tsc --noEmit`, `npm run lint` → clean. Browser: at 1440 and 375 widths the nav shows, active item glows, keyboard Tab shows the focus ring; with reduced-motion emulation (DevTools rendering) the scan bar and dot stop.
- [ ] **Step 5: Commit** — `feat(ui): HUD sidebar, header and status`.

### Task 4: Today stats helpers

**Files:**
- Create: `src/server/today/stats.ts`, `src/server/today/stats.test.ts`
- Modify: `src/server/resume/service.ts` (add `countBullets`), `src/server/resume/resume.test.ts`

**Interfaces:**
- Consumes: `Lab` (`@/server/db/schema`, status `"active"|"submitted"|"reviewed"`), `PlanItem` (kind `"skill"|"certification"|"project"|"achievement"`, status `"planned"|"in_progress"|"done"`).
- Produces:
  - `labCounts(labs: Pick<Lab, "status">[]): { active: number; submitted: number; reviewed: number }`
  - `growthCounts(items: Pick<PlanItem, "kind" | "status">[]): { inProgress: number; certsDone: number }`
  - `countBullets(db: Db): number` — all rows of `resumeBullets`, any `experienceId` (including null), any status.

- [ ] **Step 1: Write failing tests.** `stats.test.ts`:

```ts
it("labCounts counts each status and zeroes when empty", () => {
  expect(labCounts([])).toEqual({ active: 0, submitted: 0, reviewed: 0 });
  expect(labCounts([{ status: "active" }, { status: "reviewed" }, { status: "active" }]))
    .toEqual({ active: 2, submitted: 0, reviewed: 1 });
});
it("growthCounts counts in-progress items and done certifications only", () => {
  expect(growthCounts([])).toEqual({ inProgress: 0, certsDone: 0 });
  expect(growthCounts([
    { kind: "skill", status: "in_progress" }, { kind: "certification", status: "in_progress" },
    { kind: "certification", status: "done" }, { kind: "project", status: "done" },
  ])).toEqual({ inProgress: 2, certsDone: 1 });
});
```

In `resume.test.ts` add:

```ts
it("countBullets counts assigned and unassigned bullets", () => {
  expect(countBullets(db)).toBe(0);
  const e = createExperience(db, { company: "Acme", role: "Engineer", startDate: "2024-01-01" });
  createBullet(db, { text: "A", experienceId: e.id });
  createBullet(db, { text: "B", experienceId: null });
  expect(countBullets(db)).toBe(2);
});
```

- [ ] **Step 2: Run** `npx vitest run src/server/today src/server/resume/resume.test.ts` → FAIL (not defined).
- [ ] **Step 3: Implement** the three functions (`countBullets` with drizzle `count()` or `sql<number>\`count(*)\``).
- [ ] **Step 4: Run** same command → PASS.
- [ ] **Step 5: Commit** — `feat(today): lab, growth and bullet counts`.

### Task 5: Today HUD grid

**Files:**
- Create in `src/components/today/`: `Ring.tsx`, `CoreRing.tsx`, `EfficiencyPanel.tsx`, `GoalRings.tsx`, `RadarPanel.tsx`, `LabPanel.tsx`, `GrowthPanel.tsx`, `CountUp.tsx`
- Modify: `src/app/(dashboard)/page.tsx`
- Delete: `src/components/tasks/EfficiencyCard.tsx`, `src/components/goals/GoalSnapshot.tsx` (only Today imports them; confirm with grep first)

**Interfaces:**
- Consumes: `HudPanel`, `ringDashOffset`, `clampPct`, `useCountUp` (Task 2); `labCounts`, `growthCounts`, `countBullets` (Task 4); existing `dailyStats`, `completionHistory`, `listTasksForDay`, `linkOptions`, `listGoals`, `listRadar`, `latestBriefing`, `listLabs`, `listPlanItems`, `fmtMin`, `dueClass`, `QuickAdd`, `TaskList`.
- Produces:
  - `Ring({ pct, size, stroke, label, glow? }: { pct: number; size: number; stroke: number; label: string; glow?: boolean })` — SVG track + arc; arc `stroke-dasharray = C`, CSS var `--off = ringDashOffset(pct, C)`, `.animate-draw`; wrapper `role="progressbar" aria-valuenow={clampPct(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}`.
  - `CountUp({ value, suffix? }: { value: number; suffix?: string })` — client component rendering `useCountUp(value)` + suffix; `aria-hidden` (the accessible value lives on the progressbar or in sr-only text).

- [ ] **Step 1: Page layout.** `page.tsx`: visible `<h1>` "Today" (`font-hud uppercase tracking-[0.14em]`) plus KL date; grid wrapper is `@container`, inner grid one column, `@xl:grid-cols-2`, `@5xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)]` with named areas matching spec §6 (`"eff core goals" "tasks tasks radar" "lab growth radar"` at `@5xl`; `"core core" "eff goals" "tasks tasks" "radar radar" "lab growth"` at `@xl`). Pass `index` 0..6 to panels for boot stagger. All data read server-side here.
- [ ] **Step 2: CoreRing.** HudPanel "Core". 220px `Ring` with `completionPct`, label "Today's completion"; decorative `aria-hidden` dashed ring (`.animate-spin-slow`), segmented ring (`.animate-spin-rev`) and conic sweep; centre `CountUp` + "% DAY COMPLETE" and "done/total tasks". When `total === 0` centre text "0% · no tasks yet". No status line.
- [ ] **Step 3: EfficiencyPanel.** HudPanel "Efficiency". Big `done/total` (`font-hud`, glow, `CountUp`), progressbar semantics as old `EfficiencyCard`, "Estimated X · Actual Y" with `text-warning` when over, 7 bars with `.animate-grow` (stagger via `animation-delay`), weekday labels and sr-only "N of M done", same `aria-label` as before.
- [ ] **Step 4: GoalRings.** HudPanel "Goals", action link "All goals" → `/goals`. Up to 3 goals: 48px `Ring` (label `${title} progress`), title truncated, `progress%`, target date with `dueClass`. Empty: "No active goals yet."
- [ ] **Step 5: Tasks panel.** HudPanel "Today's tasks" wrapping existing `QuickAdd scheduleToday` + `TaskList` (props unchanged, same empty text).
- [ ] **Step 6: RadarPanel.** HudPanel "Radar", tag `${count} NEW` (uncapped), action link → `/radar`. Last briefing time from `latestBriefing(db)?.createdAt` (KL locale) or "No briefing yet". Top 3 `new` items as `<a target="_blank" rel="noopener noreferrer">` with truncated title and `sourceName`. Empty: "No new items. Refresh on Radar."
- [ ] **Step 7: LabPanel and GrowthPanel.** Stat tiles (`bg-surface-2 border border-border`, number `font-hud` + `CountUp`). Lab: Active / Submitted / Reviewed from `labCounts(listLabs(db))`, link → `/lab`; empty (all 0): "No labs yet." Growth · Resume: In progress / Certs done from `growthCounts(listPlanItems(db))`, Bullets from `countBullets(db)`, links → `/growth`, `/resume`.
- [ ] **Step 8: Delete** `EfficiencyCard.tsx` and `GoalSnapshot.tsx` after `grep -rn "EfficiencyCard\|GoalSnapshot" src` shows only `page.tsx`.
- [ ] **Step 9: Verify.** `npx tsc --noEmit`, `npm run lint`, `npm test` → pass. Browser on dev server: Today at 1440, 1024, 768, 375 widths, with the chat panel open once at 1440: three/two/one columns as specified, no horizontal scroll, long titles truncate; rings draw, numbers count up; reduced-motion emulation shows final numbers at once and no motion; React hydration warnings absent in console; ticking a task updates the core ring after refresh.
- [ ] **Step 10: Commit** — `feat(today): HUD grid with real-data rings and stats`.

### Task 6: Panels and headings on the other pages

**Files:**
- Modify: `src/app/(dashboard)/error.tsx`, `src/app/(dashboard)/lab/[id]/page.tsx`, `src/app/(dashboard)/radar/page.tsx`, `src/app/login/page.tsx`, `src/components/goals/GoalCard.tsx`, `src/components/growth/PlanItemCard.tsx`, `src/components/lab/LabForm.tsx`, `src/components/lab/LabReview.tsx`, `src/components/radar/FeedManager.tsx`, `src/components/radar/RadarItemRow.tsx`, `src/components/resume/EducationSection.tsx`, `src/components/resume/ExperienceSection.tsx`, `src/components/resume/ProfileForm.tsx`, and every page `h1` under `src/app/(dashboard)/**/page.tsx` and `src/app/login/page.tsx`

**Interfaces:**
- Consumes: `HudPanel`, `.hud-panel`, `.hud-title`, `font-hud` (Tasks 1–2).

- [ ] **Step 1: Find targets.** `grep -rln "rounded-lg border border-border bg-surface" src` and `grep -rn "<h1" src/app`; every hit is in scope.
- [ ] **Step 2: Swap.** A titled section → `HudPanel` (move its h2 text into `title`, keep its `id`-based `aria-labelledby` working via HudPanel). A list row or form card → replace the class string with `hud-panel` plus its padding/spacing classes. Section h2s that stay inline (`text-sm font-medium text-text-muted`) → `hud-title`.
- [ ] **Step 3: Headings.** Every page h1 adds `font-hud uppercase tracking-[0.14em]`; text unchanged.
- [ ] **Step 4: Verify.** `npx tsc --noEmit`, `npm run lint`, `npm test` → pass; `grep -rn "rounded-lg border border-border bg-surface" src` → no hits. Browser: Tasks, Goals, Growth, Radar, Lab (list and one lab), Resume, Login each render glass panels; forms still submit (add and delete one throwaway goal; never touch other owner data).
- [ ] **Step 5: Commit** — `feat(ui): HUD panels and headings across pages`.

### Task 7: Final verification

- [ ] **Step 1:** `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` → all pass (record counts).
- [ ] **Step 2:** Production preview (`command-center-prod`, port 3100): Today and one other page render; network shows no off-origin requests (fonts served from `/_next/static/media`).
- [ ] **Step 3:** Contrast spot check: `--cc-text` and `--cc-text-muted` on `--cc-bg` and on a panel ≥ 4.5:1 (compute with the computed colours).
- [ ] **Step 4:** Screenshot Today at 1440 for the owner.
