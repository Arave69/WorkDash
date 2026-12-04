# Citadel Background (Light, readable) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the Citadel image as a Light-faded app background, with every piece of text at 4.5:1 contrast or better.

**Architecture:** The image is a layer in the existing `body` background stack in `src/app/globals.css`, under a wash, a top fade and a vignette. Readability comes from four token changes and a new `.hud-strip` glass class on every piece of text that sits directly on the background. The image is served from the git-ignored `public/local/`, and the app falls back to today's look when the file is missing.

**Tech Stack:** Next.js 16 App Router, Tailwind v4 (`@layer components` in `globals.css`), React 19 server components.

**Spec:** `docs/superpowers/specs/2026-12-04-citadel-background-design.md`

## Global Constraints

- Never commit the image. Both `public/local/citadel.jpg` and `docs/design/citadel.jpg` must be git-ignored before any `git add`.
- Exact values:
  - wash `rgba(7,13,18,0.55)`
  - top fade `rgba(7,13,18,0.5)` → `rgba(7,13,18,0)` over the top 35%
  - vignette `radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(7,13,18,0.6) 100%)`
  - image `url("/local/citadel.jpg") center / cover no-repeat`
- Tokens:
  - `--cc-surface: rgba(14,28,36,0.58)`
  - `--cc-text-muted: #9FB6C0`
  - `--cc-success: #7CBCA3`
  - `--cc-danger: #DE9F9F`
- `.hud-strip` is `background: var(--cc-surface); border: 1px solid var(--cc-border); backdrop-filter: blur(12px);`, with no brackets and no animation. Padding is set in the markup.
- Every text element must reach ≥ 4.5:1 against its worst-case backdrop, measured with the Appendix script at 1280×800, 1440×900 and 1920×1080.
- `npm run build` must pass with the image absent.
- Browser checks use the owner's dev server at `http://localhost:3000` in the Browser pane.
  - Never stop or restart that server.
  - If a sign-in page appears, ask the owner to sign in. Never type the passcode.
- Do not touch dialogs, menus, the chat drawer or `docs/design/glassy dashboard.jpg`.
- Hard rules from `CLAUDE.md`:
  - Claude output never writes to the DB.
  - Never read or print `.env.local`, `data/.test-passcode`, or the owner's DB contents.
  - Never merge or force-push without the owner's consent.

## Review Focus

- **Image missing** (fresh clone or CI): the build passes and the app looks like today. Task 1 Step 6 builds without the file.
- **Text that only appears in some states:** empty-state messages, Refresh status text, Lab run status and errors, QuickAdd and ImportResume errors. Task 2 covers these by listing every container explicitly, not only through what the check script sees on screen.
- **A different laptop size crops the image differently.** Task 2 Step 5 runs the check at three sizes.
- **A glass surface without blur sits over raw image pixels** (`LabRow`, and anything the script reports with a raw backdrop). Task 2 Step 3 adds the blur, and the script measures unblurred surfaces against raw pixels.
- **Narrow windows:** strips must not cause horizontal scroll at 375px. Task 2 Step 6 checks this.

---

### Setup

- [ ] Create branch `citadel-background` from `main` (currently `13be5d5`).
- [ ] Commit the spec, this plan and the mockup: `git add docs/superpowers/specs/2026-12-04-citadel-background-design.md docs/superpowers/plans/2026-12-04-citadel-background.md docs/design/citadel-fade-mockup.html`. Message: `docs: Citadel background design, plan and mockup`.

### Task 1: Background, tokens and ignore rules

**Files:**
- Modify: `.gitignore` (append)
- Modify: `src/app/globals.css:16,21,22,24` (tokens) and `:112-120` (`body` background)
- Local only, never committed: `public/local/citadel.jpg`, a copy of `docs/design/citadel.jpg`

**Interfaces:**
- Produces: the four token values and the image at `/local/citadel.jpg`. Task 2 and the Appendix script rely on that URL.

- [ ] **Step 1: Watch the ignore check fail.** Run `git check-ignore -v public/local/citadel.jpg docs/design/citadel.jpg`. Expected: exit code 1, no output.
- [ ] **Step 2: Add the ignore rules** under a `# local-only art (never commit)` comment: `/public/local/` and `/docs/design/citadel.jpg`. Re-run Step 1's command. Expected: both paths are printed with their `.gitignore` line.
- [ ] **Step 3: Copy the image.** Run `mkdir -p public/local && cp docs/design/citadel.jpg public/local/citadel.jpg`. Then run `git status --short`. Expected: neither image is listed.
- [ ] **Step 4: Change the tokens** in `:root` to the four Global Constraints values. Update each trailing comment only if it becomes wrong.
- [ ] **Step 5: Add the layers to `body`.** Insert the vignette, then the top fade, then the wash, then the image (in that order), after the second grid `linear-gradient` and before `var(--cc-bg)`. Keep `background-attachment: fixed`. Add a one-line comment that the image is local-only and the app falls back to the plain background when it is missing.
- [ ] **Step 6: Build without the image.**
  - Run `mv public/local public/local.off && npm run build; mv public/local.off public/local`.
  - Expected: the build succeeds.
  - If it fails because the CSS pipeline cannot resolve `/local/citadel.jpg`, use the spec's fallback. Move the image layer into a `--cc-bg-image` variable set on `<body>` in `src/app/layout.tsx`, use `var(--cc-bg-image)` in the stack, record a `Ruling:` in the ledger, and re-run this step.
- [ ] **Step 7: Run the checks.** Run `npm test`, `npx tsc --noEmit` and `npm run lint`. Expected: all pass, with the same test count as `main`.
- [ ] **Step 8: Check in the browser.**
  - Open `http://localhost:3000/`.
  - The network log shows `GET /local/citadel.jpg` → 200, and a screenshot shows the faded city behind the panels.
  - Run the Appendix script. `fails` must contain nothing that is inside a `.hud-panel`. `bare` entries are expected until Task 2.
- [ ] **Step 9: Commit.** Run `git add .gitignore src/app/globals.css` (plus `src/app/layout.tsx` if Step 6 needed the fallback). Message: `feat(theme): Citadel background with Light fade and readable tokens`.

### Task 2: Glass strips behind text on the background

**Files:**
- Modify: `src/app/globals.css`: add `.hud-strip` in `@layer components`, after the `.hud-panel` rules.
- Modify: `src/app/(dashboard)/page.tsx`, `tasks/page.tsx`, `goals/page.tsx`, `growth/page.tsx`, `radar/page.tsx`, `lab/page.tsx`, `lab/[id]/page.tsx`, `resume/page.tsx`
- Modify: `src/components/resume/EducationSection.tsx`, `src/components/lab/LabWorkspace.tsx`, `src/components/lab/LabRow.tsx`

**Interfaces:**
- Consumes: the Task 1 tokens and `/local/citadel.jpg`.
- Produces: the CSS class `.hud-strip`.

- [ ] **Step 1: Watch the coverage check fail.** On `/`, `/tasks`, `/goals`, `/growth`, `/radar`, `/lab`, the first lab's detail page and `/resume`, at 1440×900, run the Appendix script. Expected: `bare` is non-empty (for example the page `h1`s). Record the counts in the ledger.
- [ ] **Step 2: Add `.hud-strip`** with the exact declarations from Global Constraints.
- [ ] **Step 3: Apply strips.** Group items as listed below; padding is the builder's call within `p-2`…`p-4`.
  - **Today:** the title row `div` gets `hud-strip`. The date `<p>` changes from `text-text-muted` to `text-text`.
  - **Tasks:** one `hud-strip` wrapper around the `h1`, the QuickAdd and From-email row, and the filter `nav`.
  - **Goals and Growth:** one `hud-strip` wrapper around the title row and the tab `nav`. The empty-state `<p>` gets `hud-strip`.
  - **Radar:**
    - the title row (holding `RefreshButton` and its status text) gets `hud-strip`;
    - the status `nav` gets `hud-strip`;
    - the empty-state `<p>` gets `hud-strip`;
    - each category `h2.hud-title` gets `hud-strip` plus padding.
  - **Lab:** the `h1` and the empty-state `<p>` get `hud-strip`. `LabRow`'s `li` gets `backdrop-blur-md`.
  - **Lab detail:** one `hud-strip` wrapper around the back link and the title row. `LabWorkspace`'s root `section` gets `hud-strip p-4`.
  - **Resume:**
    - the title row gets `hud-strip`;
    - the Experience header row gets `hud-strip`;
    - the "Unassigned drafts" `section` gets `hud-strip p-4`;
    - the "From Growth" `section` gets `hud-strip p-4`;
    - `EducationSection`'s header row gets `hud-strip`.
- [ ] **Step 4: Watch it pass at one size.** Re-run the Step 1 pages at 1440×900. Expected on every page: `bare: []`, `fails: []`, `min` ≥ 4.5.
- [ ] **Step 5: Check the other two sizes.** Repeat Step 4 at 1280×800 and 1920×1080. Expected: the same result.
- [ ] **Step 6: Check a narrow window.** At 375×812 on `/tasks`, `/radar` and `/resume`, `document.documentElement.scrollWidth <= innerWidth` is `true`.
- [ ] **Step 7: Run the checks.** Run `npm test`, `npx tsc --noEmit`, `npm run lint` and `npm run build`. Expected: all pass.
- [ ] **Step 8: Take screenshots** of `/` and `/tasks` at 1440×900 for the owner.
- [ ] **Step 9: Commit** the files listed above. Message: `feat(ui): glass strips behind text on the Citadel background`.

## Appendix: worst-case contrast check

Paste this into a Command Center page with `javascript_tool`, at least 1 second after load so the boot animations have finished. It returns `{ page, viewport, bare, fails, min }`.

- `bare` lists text with no background layer between it and the page background.
- `fails` lists text under 4.5:1.
- Elements are labelled by DOM path, not by their text, because page text is the owner's data.
- The script also leaves out the cyan and green glows, which lighten slightly, so it is only conservative for blurred glass. Every glass surface on the background must blur (`backdrop-blur-md` or `.hud-strip`/`.hud-panel`).

```js
(async () => {
  const WASH = 0.55, BG = [7, 13, 18]; // Light: top fade and vignette only darken, so they are left out
  const img = new Image(); img.src = "/local/citadel.jpg"; await img.decode();
  const W = innerWidth, H = innerHeight;
  const draw = (blur) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    if (blur) g.filter = `blur(${blur}px)`; g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh); return g.getImageData(0, 0, W, H).data; };
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (bg, f) => [0, 1, 2].map(i => bg[i] * (1 - f[3]) + f[i] * f[3]);
  const rgba = s => { const n = (s.match(/[\d.]+/g) || []).map(Number); return n.length >= 3 ? [n[0], n[1], n[2], n[3] ?? 1] : null; };
  // Content scrolls, so any text can sit over the brightest pixel on screen.
  const brightest = d => { let best = null, bl = -1; for (let i = 0; i < d.length; i += 8) { const p = over([d[i], d[i + 1], d[i + 2]], [...BG, WASH]), l = L(p); if (l > bl) { bl = l; best = p; } } return best; };
  const worstRaw = brightest(draw(0)), worstBlur = brightest(draw(12));
  const path = el => { const out = []; for (let e = el; e && e !== document.body && out.length < 5; e = e.parentElement) { const cls = [...e.classList].find(c => /hud|panel|strip|title/.test(c)); out.unshift(e.tagName.toLowerCase() + (cls ? "." + cls : "")); } return out.join(">"); };
  const bare = [], fails = []; let min = Infinity;
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest('[role="dialog"], [role="menu"], script, style, [aria-hidden="true"]')) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(el).visibility === "hidden") continue;
    const layers = []; let outer = null;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c && c[3] > 0) { layers.unshift(c); outer = e; } }
    const label = path(el); // DOM path, never page text: page text is the owner's data
    if (!layers.length) { bare.push(label); continue; }
    const base = getComputedStyle(outer).backdropFilter.includes("blur") ? worstBlur : worstRaw;
    const bg = layers.reduce(over, base);
    let fg = rgba(getComputedStyle(el).color); if (fg[3] < 1) fg = [...over(bg, fg), 1];
    const k = ratio(fg, bg); min = Math.min(min, k); if (k < 4.5) fails.push(`${label} ${k.toFixed(2)}`);
  }
  return { page: location.pathname + location.search, viewport: `${W}x${H}`, bare, fails, min: +min.toFixed(2) };
})()
```
