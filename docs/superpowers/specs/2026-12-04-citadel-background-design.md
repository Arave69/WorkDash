# Citadel background (Light, readable): design

Date: 2026-12-04 · Size: small change · Status: awaiting owner approval

## Intent

The owner wants `docs/design/citadel.jpg` (a city image) as the app background, faded the way `docs/design/dashboard-reference.png` fades its imagery. They looked at four strengths in `docs/design/citadel-fade-mockup.html` and picked **Light (readable)**: the city stays clearly visible, and every piece of text stays readable.

## Owner decisions

- **Laptop only.** The image is likely third-party art, so it must never be committed. It lives at `public/local/citadel.jpg`, which is git-ignored.
- **Fade strength: Light.** Wash `rgba(7,13,18,0.55)` over the whole image, a top fade from `0.5` to `0` over the top 35% of the screen, and a vignette whose edges reach `0.6`.
- **Readable.** All text must reach at least 4.5:1 contrast, in the worst case (the brightest part of the city behind it):
  - grey text `--cc-text-muted` changes from `#7F98A3` to `#9FB6C0`;
  - glass panels `--cc-surface` change from `rgba(14,28,36,0.55)` to `rgba(14,28,36,0.58)`;
  - the Today page date uses the main text colour (`text-text`) instead of grey.
- **Glass strips** go behind text that now sits directly on the background. The owner picked this over making that text white, which still fails in a few bright spots.

## Approaches considered

1. **Glass strips (chosen).** Every piece of text off a panel gets the same glass as the header. It passes everywhere, and the city stays Light around the strips.
2. **White text only.** Text off a panel turns white. It fails on about 1.2% of the content area, and the grey/cyan hierarchy is lost there.
3. **Dark halo (`text-shadow`).** Rejected: measured, it lifts white text only from 3.4:1 to 3.8:1.

The other strengths (Medium, Medium+, Heavy) were shown and not picked.

## Design

**Background (`src/app/globals.css`, `body`).** Add four layers to the existing `background` list, below the cyan and green glows and the grid, and above `var(--cc-bg)`. In order, top to bottom:

1. vignette: `radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(7,13,18,0.6) 100%)`
2. top fade: `linear-gradient(to bottom, rgba(7,13,18,0.5) 0, rgba(7,13,18,0) 35%)`
3. wash: `linear-gradient(rgba(7,13,18,0.55), rgba(7,13,18,0.55))`
4. image: `url("/local/citadel.jpg") center / cover no-repeat`

The existing `background-attachment: fixed` stays, so the image does not scroll. This is pure CSS, so there is no new component and no file check.

**Missing image.** If the file is absent (a fresh clone, or CI), the image layer is empty and the rest of the stack is the same colour as `--cc-bg`. The app looks as it does today. The only cost is one 404 per page load. Check this: `npm run build` must pass without the file. If the CSS pipeline tries to resolve the URL and fails, move the image layer into a `--cc-bg-image` variable set on `<body>` in `src/app/layout.tsx` (the builder decides).

**Tokens (`globals.css :root`).**
- `--cc-text-muted: #9FB6C0`
- `--cc-surface: rgba(14,28,36,0.58)`
- `--cc-success: #7CBCA3` (was `#6FB59A`) and `--cc-danger: #DE9F9F` (was `#D27C7C`). This is my call, made while planning: the mockup had no green or red text on panels. Measured worst case on a Light panel, green was at 4.23:1 and red at 3.34:1; the new values reach 4.62:1 and 4.64:1. Both colours are used only as text, dots and faint tints, never as a fill under white text, so lightening them is safe.

All four apply app-wide. The header and sidebar already use `bg-surface`, so they pick up the new glass value too. Any surface that uses `bg-surface` directly on the background without a blur (`LabRow`) gets `backdrop-blur-md`, so it reads like the other glass.

**Glass strip.** Add one new class, `.hud-strip`, in `@layer components`: `background: var(--cc-surface); border: 1px solid var(--cc-border); backdrop-filter: blur(12px);`. It has no corner brackets and no boot animation, so it stays quieter than `.hud-panel`. Padding is set in the markup. Apply it to the text that sits on the background today:

- page title rows, with their buttons: Today, Tasks, Goals, Growth, Radar, Lab, Lab detail, Resume;
- filter tab navs: Tasks, Goals, Growth, Radar;
- empty-state messages: Goals, Growth, Lab, Radar;
- section titles: Radar categories, and Resume's Experience, Unassigned drafts and From Growth;
- the Lab detail back link and its runtime/cloud/difficulty line;
- the Resume "From Growth" lines (a strip around the whole section is fine).

Grouping is the builder's call. For example, a page's title row and its tab nav can share one strip. Text already inside `.hud-panel`, header, sidebar, dialogs and menus is unchanged. The login form is already a `.hud-panel`.

**Files.** `.gitignore` gains `/public/local/` and `docs/design/citadel.jpg`. `docs/design/glassy dashboard.jpg` is the owner's file; it is left untouched and uncommitted. `docs/design/citadel-fade-mockup.html` is committed with this doc as the design record. Without the image it renders the plain background.

## Verification

- `npm test`, `npx tsc --noEmit`, `npm run lint` and `npm run build` pass, the build with the image absent.
- A browser contrast check on the real app with the image present, at 1280×800, 1440×900 and 1920×1080, on every page:
  - **Coverage:** no text element sits directly on the page background. Every text element has an ancestor with a non-transparent background.
  - **Worst case:** every text colour is at least 4.5:1 against its worst-case backdrop. The backdrop is the image after the wash, blurred 14px for glass, then the glass layers. Same method as the mockup measurements.
- Screenshots of Today and Tasks for the owner.

## Non-goals

- No image upload or picker, and no setting to turn the image on or off.
- No mobile tuning beyond keeping today's layout working. The image is laptop-only and is never committed.
- No change to dialogs, menus or the chat drawer. They are opaque (`--cc-overlay`).
