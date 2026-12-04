@AGENTS.md

# Command Center

Local-only Next.js 16 + SQLite app. Spec: `docs/superpowers/specs/2026-12-02-command-center-design.md`. Plans: `docs/superpowers/plans/`.

Commands: `npm test` (Vitest, `src/**/*.test.ts`) · `npx tsc --noEmit` · `npm run lint` · `npm run build` · `npm run db:generate`. Package manager: npm.

## Subagent & Model Routing

The main session is the orchestrator. It plans, delegates, reviews results and talks to the owner; it does not do work a cheaper agent can do.

- **Pick the lowest-cost agent that can do the task:**
  1. `fast-worker` (haiku, low effort): tests, lint, type-check, read-only searches, docs/comments, boilerplate, mock data.
  2. `feature-builder` (sonnet): standard features, UI components, CRUD endpoints, routine bug fixes, medium refactors.
  3. `senior-architect` (opus): schema/migration design, auth and security, concurrency or state bugs, performance, third-party webhook/payment logic, major architecture decisions.
- **Run independent `fast-worker` jobs in parallel** (e.g. lint, type-check and a file search in one message).
- **Never use opus** (`senior-architect`, or `model: "opus"` on any agent) for formatting, boilerplate or running tests.
- **Verify every code change.** After `feature-builder` or `senior-architect` finishes, delegate the type-check, lint and the full `npm test` to `fast-worker` before reporting the work as done. If it fails, send the failures back to the agent that wrote the code.
- **Give each subagent a self-contained brief:** the plan task text (or exact files and goal), the interfaces it must use, and the test to write first. Subagents start without this conversation.
- **Escalate, don't retry blindly.** If a `feature-builder` result fails review twice, or the problem turns out to be security, data-model or concurrency related, hand it to `senior-architect`.

## Hard rules (all agents)

- Claude output never writes to the DB. Only Accept on an Approval Card (`acceptSuggestion`) does.
- Never read or print `.env.local`, `data/.test-passcode`, or the owner's DB contents.
- Never merge or force-push without the owner's explicit consent.
