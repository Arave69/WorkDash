import { desc, eq, inArray, or } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/server/db/client";
import { DRAFT_PROJECT_BULLETS_PROMPT } from "@/lib/prompts";
import { oneLine } from "@/server/claude/context";
import { chatThreads, claudeShares, projects, projectSnippets, type ProjectEntry, type Snippet } from "@/server/db/schema";
import { STATUS_LABEL, type shareInput } from "./schemas";
import { getProject, isProjectVisible, isSnippetVisible, visibleProjectIds, yearsLabel, type ProjectDetail } from "./service";
import { getSnippet } from "./snippets";

/** `projectIds` and `snippetIds` list exactly the projects and snippets whose content is in `text`. */
export type ShareMessage = { text: string; projectIds: string[]; snippetIds: string[] };

const MAX = 38_000; // the chat route takes 40,000
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…(cut)` : s);
const list = (title: string, lines: string[]) => (lines.length ? `${title}\n${lines.join("\n")}` : "");
const join = (parts: string[]) => parts.filter(Boolean).join("\n");
const problems = (entries: ProjectEntry[]) =>
  entries.filter((e) => e.kind === "problem").map((e) => `- ${oneLine(e.text)}${e.solution ? `\n  Fix: ${e.solution}` : ""}`);
const items = (entries: ProjectEntry[], kind: ProjectEntry["kind"]) => entries.filter((e) => e.kind === kind).map((e) => `- ${oneLine(e.text)}`);

function heading({ project: p }: ProjectDetail): string {
  const years = yearsLabel(p);
  return `Project [${p.id}]: ${oneLine(p.name)} (${STATUS_LABEL[p.status]}${years ? `, ${years}` : ""})`;
}

function snippetBlock(s: Snippet, codeMax: number): string {
  const code = cut(s.code, codeMax);
  const fence = "`".repeat(Math.max(3, ...(code.match(/`+/g) ?? []).map((r) => r.length + 1)));
  return join([
    `Snippet [${s.id}]: ${oneLine(s.title)}${s.language ? ` (${oneLine(s.language)})` : ""}`,
    s.adaptNotes ? `How to adapt: ${s.adaptNotes}` : "",
    `Code:\n${fence}\n${code}\n${fence}`,
  ]);
}

/** Visible target only, re-read at send time; null when missing or hidden. */
function visibleProject(db: Db, id: string): ProjectDetail | null {
  const d = getProject(db, id);
  return d && isProjectVisible(d.project) ? d : null;
}

function projectAsk(db: Db, d: ProjectDetail, question: string): ShareMessage {
  const p = d.project;
  let text = cut(
    join([
      question,
      "",
      heading(d),
      p.context ? `Context: ${oneLine(p.context)}` : "",
      p.summary ? `Summary: ${p.summary}` : "",
      d.tags.length ? `Tags: ${d.tags.map((t) => oneLine(t.name)).join(", ")}` : "",
      list("Problems and fixes:", problems(d.entries)),
      list("What I learned:", items(d.entries, "learning")),
      list("Outcomes:", items(d.entries, "outcome")),
      list("Links:", d.links.map((l) => `- ${oneLine(l.label)}: ${oneLine(l.url)}`)),
    ]),
    MAX,
  );
  const snippetIds: string[] = [];
  // Hidden snippets (own flag or any hidden linked project) are left out entirely, titles included.
  for (const s of d.snippets.filter((s) => isSnippetVisible(db, s.id))) {
    const block = `\n\n${snippetBlock(s, 3_000)}`;
    if (text.length + block.length >= MAX) break; // whole snippets only
    text += block;
    snippetIds.push(s.id);
  }
  return { text, projectIds: [p.id], snippetIds };
}

function projectOutcomes(d: ProjectDetail): ShareMessage {
  const id = d.project.id;
  const body = join([heading(d), list("What I learned:", items(d.entries, "learning")), list("Problems and fixes:", problems(d.entries))]);
  const ask = [
    "",
    "Propose 1–5 outcomes of this project from the above.",
    `Return each as a project_entry.create suggestion with "projectId": "${id}" and "kind": "outcome".`,
    "Write nothing else into the database: no other suggestions.",
  ].join("\n");
  return { text: cut(body, MAX - ask.length - 10) + ask, projectIds: [id], snippetIds: [] };
}

function projectSimilar(db: Db, d: ProjectDetail): ShareMessage {
  const own = problems(d.entries);
  const ask = "\n\nSay which past fixes apply to this project's problems, and how.";
  let text = cut(join([heading(d), list("This project's problems:", own.length ? own : ["- (none listed yet)"])]), 10_000);
  text += "\n\nProblems and fixes from my other projects, newest first:";
  const projectIds = [d.project.id];
  const visible = visibleProjectIds(db);
  const rows = db.select({ id: projects.id }).from(projects).orderBy(desc(projects.updatedAt), desc(projects.id)).all();
  for (const { id } of rows) {
    if (id === d.project.id || !visible.has(id)) continue;
    const o = getProject(db, id)!;
    const lines = problems(o.entries);
    if (!lines.length) continue; // nothing to compare; not sent, not recorded
    const block = `\n\n${join([heading(o), ...lines])}`;
    if (text.length + block.length + ask.length >= MAX) break; // whole projects only, newest first
    text += block;
    projectIds.push(id);
  }
  return { text: text + ask, projectIds, snippetIds: [] };
}

export function buildShareMessage(db: Db, share: z.output<typeof shareInput>, question: string): ShareMessage | null {
  if (share.kind === "snippet.ask") {
    const s = getSnippet(db, share.id);
    if (!s?.visible) return null;
    return { text: `${question}\n\n${snippetBlock(s.snippet, 12_000)}`, projectIds: [], snippetIds: [s.snippet.id] };
  }
  const d = visibleProject(db, share.id);
  if (!d) return null;
  switch (share.kind) {
    case "project.ask":
      return projectAsk(db, d, question);
    case "project.outcomes":
      return projectOutcomes(d);
    case "project.similar":
      return projectSimilar(db, d);
    case "project.bullets": {
      const outcomes = d.entries.filter((e) => e.kind === "outcome").map((e) => e.text);
      // shortcut: a cut here could drop the trailing card rules; needs ~18 max-length outcomes, so trim the list if it ever happens.
      return { text: cut(DRAFT_PROJECT_BULLETS_PROMPT(d.project, outcomes), MAX), projectIds: [d.project.id], snippetIds: [] };
    }
  }
}

export function recordShares(db: Db, threadId: string, m: ShareMessage): void {
  const rows = [...m.projectIds.map((projectId) => ({ threadId, projectId })), ...m.snippetIds.map((snippetId) => ({ threadId, snippetId }))];
  if (rows.length) db.insert(claudeShares).values(rows).run();
}

export function sharedChats(db: Db, target: { projectId: string } | { snippetId: string }): { id: string; title: string }[] {
  return db
    .select({ id: chatThreads.id, title: chatThreads.title })
    .from(claudeShares)
    .innerJoin(chatThreads, eq(chatThreads.id, claudeShares.threadId))
    .where(
      "projectId" in target
        ? or(
            eq(claudeShares.projectId, target.projectId),
            inArray(claudeShares.snippetId, db.select({ id: projectSnippets.snippetId }).from(projectSnippets).where(eq(projectSnippets.projectId, target.projectId))),
          )
        : eq(claudeShares.snippetId, target.snippetId),
    )
    .groupBy(chatThreads.id)
    .orderBy(desc(chatThreads.createdAt), desc(chatThreads.id))
    .all();
}
